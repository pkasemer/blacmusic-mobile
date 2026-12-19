import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useArtist } from '@/api/blac/queries';
import { creditsByRole, type Credit } from '@/domain/credits';
import { useTheme } from '@/theme';
import { Avatar } from './Avatar';
import { Card } from './Card';
import { Text } from './Text';

/** Someone with a profile on Blac: their picture and name, opening their artist page. */
function Profile({ credit }: { credit: Credit & { artistId: string } }) {
  const router = useRouter();
  // Credits carry no picture, so the profile is looked up (and kept, for the page it opens).
  const artist = useArtist(credit.artistId);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/artist/[id]', params: { id: credit.artistId } })}
      accessibilityRole="link"
      accessibilityLabel={credit.name}
      hitSlop={4}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', opacity: pressed ? 0.6 : 1 })}
    >
      <Avatar url={artist.data?.avatarUrl} name={credit.name} size={32} />
      <Text variant="body" color="accent" numberOfLines={1} style={{ flexShrink: 1 }}>
        {credit.name}
      </Text>
    </Pressable>
  );
}

/** Who did one job: pictures and names when any of them has a profile, else just the names in a line. */
function People({ people }: { people: Credit[] }) {
  if (!people.some((p) => p.artistId)) return <Text variant="body">{people.map((p) => p.name).join(', ')}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 8, paddingTop: 3 }}>
      {people.map((p, i) =>
        p.artistId ? (
          <Profile key={`${p.name}-${i}`} credit={p as Credit & { artistId: string }} />
        ) : (
          <Text key={`${p.name}-${i}`} variant="body">
            {p.name}
          </Text>
        ),
      )}
    </View>
  );
}

/** One row for each role, with a thin line between rows, like the Details card. `last`: nothing follows the rows. */
function RoleRows({ credits, last }: { credits: Credit[]; last: boolean }) {
  const { colors } = useTheme();
  const rows = creditsByRole(credits);
  return (
    <View>
      {rows.map((g, row) => (
        <View key={g.role} style={{ gap: 3, paddingVertical: 12, borderBottomWidth: last && row === rows.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
          <Text variant="caption" color="textSecondary">
            {g.role}
          </Text>
          <People people={g.people} />
        </View>
      ))}
    </View>
  );
}

/**
 * The "Credits" block of a page. For a release of several songs (`perTrack`) it shows the credits for the whole release
 * first, then the ones for each song under that song's name; for one song, or a release of one, it simply lists
 * everything by role. Nothing is drawn when nobody is credited.
 */
export function CreditsSection({ credits, perTrack }: { credits: Credit[] | null | undefined; perTrack?: boolean }) {
  if (!credits || credits.length === 0) return null;
  const whole = credits.filter((c) => !c.trackId);
  const tracks = new Map<string, { title: string; items: Credit[] }>();
  if (perTrack) {
    for (const c of credits) {
      if (!c.trackId) continue;
      const entry = tracks.get(c.trackId) ?? { title: c.trackTitle ?? 'Song', items: [] };
      entry.items.push(c);
      tracks.set(c.trackId, entry);
    }
  }
  const flat = perTrack ? whole : credits;

  return (
    <View style={{ gap: 12, paddingHorizontal: 20 }}>
      <Text variant="title">Credits</Text>
      <Card style={{ paddingHorizontal: 16 }}>
        {flat.length > 0 ? <RoleRows credits={flat} last={tracks.size === 0} /> : null}
        {[...tracks.entries()].map(([id, t], i) => (
          <View key={id}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ paddingTop: 14 }}>
              {t.title}
            </Text>
            <RoleRows credits={t.items} last={i === tracks.size - 1} />
          </View>
        ))}
      </Card>
    </View>
  );
}
