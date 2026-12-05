/** The listener's favourite artists, at the foot of the Library: round pictures, three across. */
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries } from '@tanstack/react-query';
import { blacApi } from '@/api/blac';
import { musicKeys } from '@/api/blac/queries';
import { useFavouriteArtistIds } from '@/onboarding/favouriteArtists';
import { useAuthStore } from '@/store/authStore';
import { haptics } from '@/utils/haptics';
import { Avatar } from './Avatar';
import { Text } from './Text';
import { VerifiedBadge } from './VerifiedBadge';

/** The most shown here; the rest are in Music preferences. */
const SHOWN = 12;
const SIDE = 20;
const GAP = 14;
const COLUMNS = 3;

export function FavouriteArtistsGrid() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const signedIn = useAuthStore((s) => !!s.user);
  const ids = useFavouriteArtistIds();
  // The ones marked last come first.
  const shown = [...(ids ?? [])].reverse().slice(0, SHOWN);
  const artists = useQueries({
    queries: shown.map((id) => ({ queryKey: musicKeys.artist(id), queryFn: () => blacApi.getArtist(id), staleTime: 5 * 60 * 1000 })),
  }).flatMap((q) => (q.data ? [q.data] : []));
  if (!signedIn || ids === undefined) return null;
  const size = Math.min(110, Math.floor((width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS));
  const column = Math.floor((width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const manage = () => {
    haptics.select();
    router.push({ pathname: '/music-preferences/[section]', params: { section: 'artists' } });
  };

  return (
    <View style={{ gap: 14, paddingTop: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: SIDE }}>
        <Text variant="title" accessibilityRole="header" style={{ flexShrink: 1, fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 }}>
          Favourite artists
        </Text>
        <Pressable onPress={manage} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change your favourite artists">
          <Text variant="bodyStrong" color="accent">
            Edit
          </Text>
        </Pressable>
      </View>
      {ids.length === 0 ? (
        <Text variant="body" color="textSecondary" style={{ paddingHorizontal: SIDE }}>
          Mark an artist as a favourite on their page and they will show here.
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 18, paddingHorizontal: SIDE }}>
          {artists.map((artist) => (
            <Pressable
              key={artist.id}
              onPress={() => {
                haptics.select();
                router.push({ pathname: '/artist/[id]', params: { id: artist.id } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open artist ${artist.name}`}
              style={({ pressed }) => ({ width: column, alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}
            >
              <Avatar url={artist.avatarUrl} name={artist.name} size={size} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: column }}>
                <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, textAlign: 'center' }}>
                  {artist.name}
                </Text>
                {artist.verification === 'verified' ? <VerifiedBadge size={13} /> : null}
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
