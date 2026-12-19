import { FlatList, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Play } from 'lucide-react-native';
import { blacApi } from '@/api/blac';
import { useAlbum } from '@/api/blac/queries';
import { releaseLine } from '@/domain/artists';
import { pageForTarget, type Banner, type Pin } from '@/api/blac/surface';
import { playQueue } from '@/audio/music/musicEngine';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Artwork } from './Artwork';
import { Avatar } from './Avatar';
import { Text } from './Text';

/** The team's message at the top of Home: a picture, a line or two, and a tap that opens what it is about. */
export function HomeBanner({ banner }: { banner: Banner }) {
  const { colors } = useTheme();
  const router = useRouter();
  const page = pageForTarget(banner.type, banner.linkId);
  return (
    <Pressable
      disabled={!page}
      onPress={() => {
        haptics.select();
        if (page) router.push(page as never);
      }}
      accessibilityRole={page ? 'button' : 'text'}
      accessibilityLabel={banner.body ? `${banner.title}. ${banner.body}` : banner.title}
      style={({ pressed }) => ({
        marginHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 12,
        borderRadius: radius.card,
        borderCurve: 'continuous',
        backgroundColor: colors.surfaceAlt,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {banner.imageUrl ? <Artwork id={banner.id} logoUrl={banner.imageUrl} size={64} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline" numberOfLines={2}>
          {banner.title}
        </Text>
        {banner.body ? (
          <Text variant="caption" color="textSecondary" numberOfLines={3}>
            {banner.body}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const CARD = 140;

/** "new_this_week" as "New this week". */
export const slotTitle = (slot: string) => {
  const words = slot.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** One row the team pinned to Home: releases, artists and playlists in the order they set. */
export function PinsShelf({ slot, pins }: { slot: string; pins: Pin[] }) {
  const router = useRouter();
  // A newer server may pin kinds of thing this build has never heard of: leave those out.
  const shown = pins.filter((p) => p.target && pageForTarget(p.target.targetType, p.target.targetId));
  if (shown.length === 0) return null;
  /** A pinned song plays on tap; if it can't be fetched, its page says why. */
  const play = async (id: string) => {
    const track = await blacApi.getTrack(id).catch(() => null);
    if (track) playQueue([track], 0);
    else router.push({ pathname: '/track/[id]', params: { id } });
  };
  return (
    <View style={{ gap: 14 }}>
      <Text variant="title" style={{ paddingHorizontal: 20 }}>
        {slotTitle(slot)}
      </Text>
      <FlatList
        horizontal
        data={shown}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
        renderItem={({ item }) => <PinCard pin={item} onPlay={play} />}
      />
    </View>
  );
}

/** One pinned thing: its cover, its name and whose it is. A song carries a play button and plays on tap. */
function PinCard({ pin, onPlay }: { pin: Pin; onPlay: (trackId: string) => void }) {
  const router = useRouter();
  const { target } = pin;
  const song = target.targetType === 'track';
  const artist = target.targetType === 'artist';
  const page = pageForTarget(target.targetType, target.targetId);
  // The server names the artist of a pinned song, not of a release: look that one up.
  const album = useAlbum(target.targetType === 'release' && !target.artistName ? target.targetId : '');
  const by = artist ? '' : (target.artistName ?? (album.data ? releaseLine(album.data.album) : ''));
  const name = by ? `${target.title} by ${by}` : target.title;
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        if (song) onPlay(target.targetId);
        else if (page) router.push(page as never);
      }}
      accessibilityRole="button"
      accessibilityLabel={song ? `Play ${name}` : `Open ${name}`}
      style={({ pressed }) => ({ width: CARD, gap: 8, opacity: pressed ? 0.7 : 1 })}
    >
      {artist ? (
        <View style={{ alignItems: 'center' }}>
          <Avatar url={target.imageUrl} name={target.title} size={CARD} />
        </View>
      ) : (
        <View>
          <Artwork id={target.targetId} logoUrl={target.imageUrl || null} size={CARD} />
          {song ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
                {/* Nudged right: a triangle looks off-centre when its box is centred. */}
                <Play size={22} color="#000000" fill="#000000" style={{ marginLeft: 3 }} />
              </View>
            </View>
          ) : null}
        </View>
      )}
      <View style={{ gap: 1 }}>
        <Text variant="headline" numberOfLines={1} style={artist ? { textAlign: 'center' } : undefined}>
          {target.title}
        </Text>
        {by ? (
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {by}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
