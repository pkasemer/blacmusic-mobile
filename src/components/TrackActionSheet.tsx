import { useState, type ReactElement } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { CircleCheck, Disc3, Download, Flag, Heart, Info, ListEnd, ListMinus, ListPlus, Radio, Share2, UserRound, CircleSlash } from 'lucide-react-native';
import { addToQueue } from '@/audio/music/musicEngine';
import { queuedAhead } from '@/audio/music/queue';
import { startMix } from '@/audio/music/startMix';
import type { Track } from '@/domain/types';
import { confirmRemoveDownload } from '@/offline/confirmRemove';
import { downloadBlockReason, downloadItem } from '@/offline/downloads';
import { useDownload } from '@/store/downloadStore';
import { recordLike } from '@/stats/signals';
import { useFavouritesStore, useIsFavourite } from '@/store/favouritesStore';
import { useMusicStore } from '@/store/musicStore';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { artistLine, artistsOf } from '@/domain/artists';
import { setExcluded } from '@/taste/exclusions';
import { useIsExcluded } from '@/store/tasteStore';
import { showToast } from '@/store/toastStore';
import { USES_BACKEND } from '@/api/blac';
import { shareLink, webLink } from '@/utils/share';
import { Artwork } from './Artwork';
import { useReport } from './Report';
import { BottomSheet } from './BottomSheet';
import { MenuGroup, MenuRow, QuickAction } from './Menu';
import { PlayerOutputGroup } from './PlayerOutput';
import { AddToPlaylistSheet } from './PlaylistSheets';
import { SongArtists } from './SongArtists';
import { SongArtistsSheet } from './SongArtistsSheet';
import { Text } from './Text';

/**
 * The "more" menu for one song, as a sheet that slides up from the bottom. At the top, the song; then what is done most
 * (like, add to a playlist, download) side by side; then rows in groups: playing, going somewhere, the rest, and last
 * sharing on its own.
 * `track` is the song to show it for, or `null` for closed.
 */
function TrackActionSheet({
  track,
  options,
  onClose,
  onAddToPlaylist: openAddToPlaylist,
  onArtists: openArtists,
}: {
  track: Track | null;
  options?: TrackMenuOptions;
  onClose: () => void;
  onAddToPlaylist: (track: Track) => void;
  onArtists: (track: Track) => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [mixBusy, setMixBusy] = useState(false);
  const id = track?.id ?? '';
  const favourite = useIsFavourite(id);
  const toggleFavourite = useFavouritesStore((s) => s.toggle);
  const download = useDownload(id);
  const excluded = useIsExcluded(id);
  const report = useReport();
  /** How many queued songs would play before this one. `null` when nothing is playing. */
  const queuedBefore = useMusicStore((s) => (s.active ? queuedAhead(s.queue, s.index, s.waiting).length : null));

  return (
    <BottomSheet visible={track !== null} onClose={onClose}>
      {(dismiss) => (track ? menu(track, dismiss) : null)}
    </BottomSheet>
  );

  function menu(track: Track, dismiss: (after?: () => void) => void) {
  const blocked = downloadBlockReason(track);
  const downloaded = download?.state === 'done';
  const downloading = download?.state === 'queued' || download?.state === 'downloading';

  const onQueue = () => {
    addToQueue(track);
    dismiss();
  };

  const onFavourite = () => {
    const added = toggleFavourite(track.id);
    recordLike(track.id, added);
    if (added) haptics.success();
    else haptics.light();
    dismiss();
  };

  const onDownload = () => {
    if (download && (downloaded || downloading)) {
      // The menu goes first, then the question.
      dismiss(() => setTimeout(() => confirmRemoveDownload(download), 250));
      return;
    }
    if (!blocked) downloadItem(track);
    dismiss();
  };

  const onAddToPlaylist = () => {
    haptics.select();
    dismiss(() => openAddToPlaylist(track));
  };

  const onRemove = () => {
    haptics.warning();
    dismiss(() => options?.onRemove?.());
  };

  const onTaste = () => {
    haptics.select();
    setExcluded(track.id, !excluded);
    dismiss(() => showToast(excluded ? 'Back in your taste profile' : 'Left out of your taste profile'));
  };

  const onShare = () => {
    haptics.select();
    // The share sheet opens over this menu, which closes afterwards: iPhone drops a sheet asked for while the menu is
    // still sliding away.
    void shareLink(`Listen to "${track.title}" by ${artistLine(track)} on Blac`, webLink(`/track/${track.id}`)).then(() => dismiss());
  };

  const onArtist = () => {
    haptics.select();
    dismiss(() => openArtists(track));
  };

  const releaseId = track.releaseId;
  const onThatAlbum = !!releaseId && pathname === `/album/${releaseId}`;
  const onAlbum = () => {
    haptics.select();
    dismiss(() => {
      // The full player gets out of the way; the page may be right behind it already.
      options?.onNavigate?.();
      if (releaseId && !onThatAlbum) router.push({ pathname: '/album/[id]', params: { id: releaseId } });
    });
  };

  const onThatSong = pathname === `/track/${track.id}`;
  const onSong = () => {
    haptics.select();
    dismiss(() => {
      options?.onNavigate?.();
      if (!onThatSong) router.push({ pathname: '/track/[id]', params: { id: track.id } });
    });
  };

  const onSleep = () => {
    haptics.select();
    // The next sheet waits until this one has gone.
    dismiss(() => setTimeout(() => options?.onSleepTimer?.(), 250));
  };

  const onMix = async () => {
    haptics.select();
    setMixBusy(true);
    const started = await startMix(track);
    setMixBusy(false);
    // The mix is playing: close the menu and show what is in it.
    if (started) {
      dismiss(() => {
        options?.onNavigate?.();
        router.push({ pathname: '/mix/[id]', params: { id: track.id } });
      });
    }
  };

  const iconColor = colors.text;
  const ICON = 20;
  const artists = artistsOf(track);
  const canGoToAlbum = !!releaseId && (!onThatAlbum || !!options?.onNavigate);
  const canGoToArtist = artists.some((a) => a.id);
  const canGoToSong = !onThatSong || !!options?.onNavigate;
  const offersTaste = !!options?.taste && USES_BACKEND;

  return (
    <View style={{ flexShrink: 1 }}>
      {/* Which song this is for */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <Artwork id={track.id} logoUrl={track.artworkUrl} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={2} style={{ fontSize: 17, lineHeight: 22, fontWeight: '700' }}>
            {track.title}
          </Text>
          <SongArtists item={track} />
        </View>
      </View>

      <ScrollView style={{ flexShrink: 1 }} bounces={false} contentContainerStyle={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
          <QuickAction
            icon={<Heart size={ICON} color={favourite ? colors.accent : iconColor} fill={favourite ? colors.accent : 'none'} />}
            label={favourite ? 'Liked' : 'Like'}
            hint={favourite ? 'Remove from likes' : 'Add to likes'}
            active={favourite}
            onPress={onFavourite}
          />
          <QuickAction icon={<ListPlus size={ICON} color={iconColor} />} label="Playlist" hint="Add to playlist" onPress={onAddToPlaylist} />
          <QuickAction
            icon={
              downloading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : downloaded ? (
                <CircleCheck size={ICON} color={colors.accent} />
              ) : (
                <Download size={ICON} color={iconColor} />
              )
            }
            label={downloaded ? 'Saved' : downloading ? 'Saving' : 'Download'}
            hint={downloaded ? 'Downloaded. Tap to remove' : downloading ? 'Downloading. Tap to stop' : (blocked ?? 'Download')}
            active={downloaded}
            disabled={!!blocked && !download}
            onPress={onDownload}
          />
        </View>
        {blocked && !download ? (
          <Text variant="caption" color="textSecondary" style={{ paddingHorizontal: 20, textAlign: 'center' }}>
            {blocked}
          </Text>
        ) : null}

        <MenuGroup>
          <MenuRow
            icon={<ListEnd size={ICON} color={iconColor} />}
            label="Add to queue"
            value={queuedBefore === null ? 'Plays now' : queuedBefore === 0 ? 'Next' : `After ${queuedBefore} queued`}
            onPress={onQueue}
          />
          <MenuRow
            icon={mixBusy ? <ActivityIndicator size="small" color={colors.accent} /> : <Radio size={ICON} color={iconColor} />}
            label={mixBusy ? 'Making your mix…' : 'Start mix'}
            value={mixBusy ? undefined : 'Songs like this'}
            onPress={onMix}
            disabled={mixBusy}
          />
        </MenuGroup>

        {options?.onSleepTimer ? <PlayerOutputGroup onSleepTimer={onSleep} /> : null}

        {canGoToSong || canGoToAlbum || canGoToArtist ? (
          <MenuGroup>
            {canGoToSong ? <MenuRow icon={<Info size={ICON} color={iconColor} />} label="Song details" opens onPress={onSong} /> : null}
            {canGoToAlbum ? <MenuRow icon={<Disc3 size={ICON} color={iconColor} />} label="Go to album" value={track.albumTitle ?? undefined} opens onPress={onAlbum} /> : null}
            {canGoToArtist ? (
              <MenuRow icon={<UserRound size={ICON} color={iconColor} />} label={artists.length > 1 ? 'Go to artists' : 'Go to artist'} value={artistLine(track)} opens onPress={onArtist} />
            ) : null}
          </MenuGroup>
        ) : null}

        {offersTaste || options?.onRemove ? (
          <MenuGroup>
            {offersTaste ? (
              <MenuRow
                icon={<CircleSlash size={ICON} color={excluded ? colors.accent : iconColor} />}
                label={excluded ? 'Include in taste profile' : 'Exclude from taste profile'}
                hint={excluded ? "Include in my taste profile. It isn't shaping your recommendations now" : "Exclude from my taste profile, so it doesn't shape your recommendations"}
                selected={excluded}
                onPress={onTaste}
              />
            ) : null}
            {options?.onRemove ? <MenuRow icon={<ListMinus size={ICON} color={colors.danger} />} label={options.removeLabel ?? 'Remove from this playlist'} danger onPress={onRemove} /> : null}
          </MenuGroup>
        ) : null}

        <MenuGroup>
          <MenuRow icon={<Share2 size={ICON} color={iconColor} />} label="Share" onPress={onShare} />
          {USES_BACKEND ? <MenuRow icon={<Flag size={ICON} color={iconColor} />} label="Report" onPress={() => dismiss(() => setTimeout(() => report('track', track.id, 'this song'), 350))} /> : null}
        </MenuGroup>
      </ScrollView>
    </View>
  );
  }
}

/** Extra things a screen can add to the menu for the song it opened. */
export interface TrackMenuOptions {
  /** Shows a red "Remove from this playlist" row that runs this. */
  onRemove?: () => void;
  /** Runs just before the menu opens another page (the full player uses it to close itself first). */
  onNavigate?: () => void;
  /** Offers leaving the song out of the listener's taste profile (the player's menu). */
  taste?: boolean;
  /** The player's menu: adds its section with AirPlay and the sleep timer, which this opens. */
  onSleepTimer?: () => void;
  removeLabel?: string;
}

/**
 * Hook for the three-dots menu: `menu.open(track)` from a row's "more" button, and render `menu.sheet` once
 * anywhere in the screen. It also hosts the sheets the menu leads to: "Add to playlist" and the song's artists.
 */
export function useTrackMenu(): { open: (track: Track, options?: TrackMenuOptions) => void; sheet: ReactElement } {
  const [open, setOpen] = useState<{ track: Track; options?: TrackMenuOptions } | null>(null);
  const [adding, setAdding] = useState<Track | null>(null);
  const [artists, setArtists] = useState<{ track: Track; onNavigate?: () => void } | null>(null);
  const router = useRouter();
  return {
    open: (track, options) => setOpen({ track, options }),
    sheet: (
      <>
        <TrackActionSheet
          track={open?.track ?? null}
          options={open?.options}
          onClose={() => setOpen(null)}
          onAddToPlaylist={setAdding}
          onArtists={(track) => setArtists({ track, onNavigate: open?.options?.onNavigate })}
        />
        <SongArtistsSheet
          track={artists?.track ?? null}
          onClose={() => setArtists(null)}
          onOpen={(id) => {
            artists?.onNavigate?.();
            router.push({ pathname: '/artist/[id]', params: { id } });
          }}
        />
        <AddToPlaylistSheet track={adding} onClose={() => setAdding(null)} />
      </>
    ),
  };
}
