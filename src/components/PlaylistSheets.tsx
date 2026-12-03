import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { Alert } from '@/utils/alert';
import { Check, Globe, Lock, Plus } from 'lucide-react-native';
import { artistLine } from '@/domain/artists';
import { blacApi } from '@/api/blac';
import { refreshPlaylistQueries } from '@/api/blac/playlistCache';
import { useMyPlaylistsFor } from '@/api/blac/queries';
import type { Playlist, Track } from '@/domain/types';
import { recordPlaylistAdd } from '@/stats/signals';
import { showToast } from '@/store/toastStore';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { BottomSheet } from './BottomSheet';
import { PlaylistCover } from './PlaylistCover';
import { PlaylistFormSheet } from './PlaylistForm';
import { Text } from './Text';

const visibilityText = (isPublic: boolean) => (isPublic ? 'Public' : 'Private');

function PickerRow({ playlist, onPress }: { playlist: Playlist; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${playlist.name}${playlist.containsTrack ? ', already added' : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 8,
        paddingHorizontal: 20,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
      })}
    >
      <PlaylistCover playlist={playlist} size={48} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="headline" numberOfLines={1}>
          {playlist.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {playlist.isPublic ? <Globe size={12} color={colors.textTertiary} /> : <Lock size={12} color={colors.textTertiary} />}
          <Text variant="caption" color="textSecondary">
            {visibilityText(playlist.isPublic)} · {playlist.trackCount} {playlist.trackCount === 1 ? 'song' : 'songs'}
          </Text>
        </View>
      </View>
      {playlist.containsTrack ? <Check size={20} color={colors.accent} /> : null}
    </Pressable>
  );
}

function AddToPlaylist({ track, dismiss, onNew }: { track: Track; dismiss: (after?: () => void) => void; onNew: () => void }) {
  const { colors } = useTheme();
  const query = useMyPlaylistsFor(track.id);

  const add = async (playlist: Playlist) => {
    try {
      await blacApi.addToPlaylist(playlist.id, track.id);
      recordPlaylistAdd(track.id, playlist.id);
      refreshPlaylistQueries(playlist.id);
      haptics.success();
      dismiss(() => showToast(`Added to ${playlist.name}`));
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't add it", e instanceof Error ? e.message : 'Try again.');
    }
  };

  const choose = (playlist: Playlist) => {
    if (!playlist.containsTrack) {
      void add(playlist);
      return;
    }
    Alert.alert('Already in this playlist', `"${track.title}" is already in ${playlist.name}. Add it again?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Add again', onPress: () => void add(playlist) },
    ]);
  };

  const playlists = query.data ?? [];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
        <Text variant="title">Add to playlist</Text>
        <Text variant="caption" color="textSecondary" numberOfLines={1}>
          {track.title} · {artistLine(track)}
        </Text>
      </View>

      <Pressable
        onPress={() => {
          haptics.select();
          // This sheet goes first, then the form slides up.
          dismiss(onNew);
        }}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          paddingVertical: 8,
          paddingHorizontal: 20,
          backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        })}
      >
        <View style={{ width: 48, height: 48, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
          <Plus size={22} color={colors.accent} />
        </View>
        <Text variant="headline">New playlist</Text>
      </Pressable>

      {query.isPending ? (
        <ActivityIndicator color={colors.accent} style={{ paddingVertical: 24 }} />
      ) : query.isError ? (
        <Text variant="body" color="textSecondary" style={{ padding: 20 }}>
          {"Couldn't load your playlists. Check your connection and try again."}
        </Text>
      ) : (
        <FlatList
          data={playlists}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PickerRow playlist={item} onPress={() => choose(item)} />}
          style={{ maxHeight: 360 }}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </View>
  );
}

/** A playlist made from a song's menu starts with that song in it. */
function addFirstSong(created: Playlist, track: Track) {
  blacApi
    .addToPlaylist(created.id, track.id)
    .then(() => {
      recordPlaylistAdd(track.id, created.id);
      refreshPlaylistQueries(created.id);
      showToast(`Added to ${created.name}`);
    })
    .catch(() => showToast(`Made ${created.name}, but couldn't add the song`));
}

/** How long a sheet that has just closed needs before another can slide up. */
const NEXT_SHEET_MS = 250;

/** Sheet that lists your playlists so a song can be added to one, or to a new one. `track` is `null` when closed. */
export function AddToPlaylistSheet({ track, onClose }: { track: Track | null; onClose: () => void }) {
  // The song a new playlist is being made for: kept here, as the list sheet closes before the form opens.
  const [newFor, setNewFor] = useState<Track | null>(null);
  return (
    <>
      <BottomSheet visible={track !== null} onClose={onClose}>
        {(dismiss) => (track ? <AddToPlaylist track={track} dismiss={dismiss} onNew={() => setTimeout(() => setNewFor(track), NEXT_SHEET_MS)} /> : null)}
      </BottomSheet>
      <PlaylistFormSheet visible={newFor !== null} onClose={() => setNewFor(null)} onDone={(created) => newFor && addFirstSong(created, newFor)} />
    </>
  );
}
