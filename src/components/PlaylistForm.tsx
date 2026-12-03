import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { Alert } from '@/utils/alert';
import { Globe, ImagePlus, Lock, Pencil } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { File } from 'expo-file-system';
import { blacApi } from '@/api/blac';
import { refreshPlaylistQueries } from '@/api/blac/playlistCache';
import { studioApi } from '@/api/blac/studio';
import type { Playlist } from '@/domain/types';
import { showToast } from '@/store/toastStore';
import { radius, useTheme } from '@/theme';
import { fontStyle } from '@/theme/fonts';
import { choosePlaylistCover } from '@/uploads/pickCover';
import { haptics } from '@/utils/haptics';
import { PlaylistCover } from './PlaylistCover';
import { Text } from './Text';

const COVER = 168;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;
/** How long the sheet takes to slide away; what opens next waits for it. */
const SLIDE_MS = 420;

/** A labelled text box. While you are typing in it, its edge lights up and the room left is counted. */
function Field({ label, value, max, inputRef, multiline, ...input }: { label: string; value: string; max: number; inputRef?: React.Ref<ComponentRef<typeof TextInput>> } & TextInputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
        {focused ? (
          <Text variant="caption" color="textTertiary">
            {value.length}/{max}
          </Text>
        ) : null}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        maxLength={max}
        multiline={multiline}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...input}
        style={{
          ...fontStyle('400'),
          fontSize: 16,
          color: colors.text,
          borderWidth: 1.5,
          borderColor: focused ? colors.accent : colors.border,
          backgroundColor: colors.surfaceAlt,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingTop: 14,
          paddingBottom: 14,
          minHeight: multiline ? 108 : 52,
          ...(multiline ? { textAlignVertical: 'top' as const, lineHeight: 22 } : null),
        }}
      />
    </View>
  );
}

/**
 * The form for a playlist: a square cover, a name, an optional description and whether it is public. Cancel and
 * Create (or Save) stay at the top, where the keyboard cannot cover them; everything else scrolls, and the box being
 * typed in is brought into view.
 */
function PlaylistForm({ playlist, close, onDone, onDeleted }: { playlist?: Playlist; close: (after?: () => void) => void; onDone?: (playlist: Playlist) => void; onDeleted?: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(playlist?.name ?? '');
  const [description, setDescription] = useState(playlist?.description ?? '');
  const [isPublic, setIsPublic] = useState(playlist?.isPublic ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A cover chosen now but not saved yet; `removing` takes the saved one off.
  const [picked, setPicked] = useState<File | null>(null);
  const [removing, setRemoving] = useState(false);
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);

  // The server draws a four-picture cover for a playlist with none of its own: that one cannot be removed.
  const ownCover = !!playlist?.artworkUrl && !playlist.artworkUrl.includes('/media/mosaic/');
  const hasChosenCover = !!picked || (ownCover && !removing);
  const showsSongCovers = !picked && !removing && !!playlist && !!(playlist.artworkUrl || playlist.artworkUrls.length > 0);
  const changed =
    !!picked || removing || name.trim() !== (playlist?.name ?? '') || description.trim() !== (playlist?.description ?? '') || isPublic !== (playlist?.isPublic ?? false);
  const canSave = name.trim().length > 0 && !busy && (!playlist || changed);

  const cancel = () => {
    if (busy) return;
    haptics.select();
    Keyboard.dismiss();
    if (!changed) return close();
    Alert.alert(playlist ? 'Discard your changes?' : 'Discard this playlist?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => close() },
    ]);
  };

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    Keyboard.dismiss();
    try {
      // The picture goes up first: if it cannot, nothing is made or changed, and Create can simply be tried again.
      const coverImageId = picked ? await studioApi.uploadCover(picked) : removing ? '' : undefined;
      let saved = playlist
        ? await blacApi.updatePlaylist(playlist.id, { name, description, isPublic, ...(coverImageId !== undefined ? { coverImageId } : {}) })
        : await blacApi.createPlaylist({ name, description, isPublic });
      if (!playlist && coverImageId) {
        try {
          saved = await blacApi.updatePlaylist(saved.id, { coverImageId });
        } catch {
          // The playlist is made: say so rather than make a second one on trying again.
          showToast("Playlist made, but the cover couldn't be added. Edit it to try again.");
        }
      }
      refreshPlaylistQueries(saved.id);
      haptics.success();
      close(() => onDone?.(saved));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      haptics.error();
      setBusy(false);
    }
  };

  const pickCover = async () => {
    Keyboard.dismiss();
    const file = await choosePlaylistCover();
    if (!file) return;
    setPicked(file);
    setRemoving(false);
    setError(null);
  };

  const confirmDelete = () => {
    if (!playlist) return;
    haptics.warning();
    Alert.alert('Delete this playlist?', 'The songs stay in Blac. Only the playlist is removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await blacApi.deletePlaylist(playlist.id);
            refreshPlaylistQueries(playlist.id);
            showToast('Playlist deleted');
            close(() => onDeleted?.());
          } catch (e) {
            Alert.alert("Couldn't delete", e instanceof Error ? e.message : 'Try again.');
          }
        },
      },
    ]);
  };

  const VisibilityIcon = isPublic ? Globe : Lock;

  return (
    // iPhone's sheet already starts below the status bar; Android's fills the screen.
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.surface, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }}>
      {Platform.OS === 'ios' ? <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginTop: 8 }} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 60, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Pressable onPress={cancel} disabled={busy} hitSlop={10} accessibilityRole="button" style={{ minWidth: 76, paddingVertical: 8, opacity: busy ? 0.4 : 1 }}>
          <Text variant="body" color="textSecondary" style={{ fontSize: 16 }}>
            Cancel
          </Text>
        </Pressable>
        <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontSize: 17 }}>
          {playlist ? 'Edit playlist' : 'New playlist'}
        </Text>
        <View style={{ minWidth: 76, alignItems: 'flex-end' }}>
          <Pressable
            onPress={() => void save()}
            disabled={!canSave}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave, busy }}
            style={({ pressed }) => ({ minWidth: 76, height: 36, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: !canSave && !busy ? 0.4 : pressed ? 0.85 : 1 })}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Text variant="bodyStrong" color="onPrimary">
                {playlist ? 'Save' : 'Create'}
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: insets.bottom + 32, gap: 22, width: '100%', maxWidth: 560, alignSelf: 'center' }}
        // iPhone makes room for the keyboard and brings the box being typed in into view.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        {/* The square cover: tap it to choose a picture */}
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={() => void pickCover()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={hasChosenCover ? 'Change cover art' : 'Add cover art'}
            style={({ pressed }) => ({ width: COVER, height: COVER, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.8 : 1 })}
          >
            {picked ? (
              <Image source={{ uri: picked.uri }} style={{ width: COVER, height: COVER }} resizeMode="cover" />
            ) : showsSongCovers ? (
              <PlaylistCover playlist={playlist} size={COVER} />
            ) : (
              <>
                <ImagePlus size={34} color={colors.accent} />
                <Text variant="caption" color="textSecondary">
                  Add cover
                </Text>
              </>
            )}
            {picked || showsSongCovers ? (
              <View style={{ position: 'absolute', right: 8, bottom: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.65)' }}>
                <Pencil size={15} color="#FFFFFF" />
              </View>
            ) : null}
          </Pressable>
          {hasChosenCover ? (
            <Pressable
              onPress={() => {
                haptics.select();
                if (picked) setPicked(null);
                else setRemoving(true);
              }}
              disabled={busy}
              hitSlop={10}
              accessibilityRole="button"
            >
              <Text variant="bodyStrong" color="danger">
                Remove cover
              </Text>
            </Pressable>
          ) : (
            <Text variant="caption" color="textTertiary" style={{ textAlign: 'center' }}>
              Optional. Without one, Blac uses the songs&apos; covers.
            </Text>
          )}
        </View>

        <Field label="Name" value={name} onChangeText={setName} max={NAME_MAX} placeholder="Sunday drive" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => descriptionRef.current?.focus()} editable={!busy} />
        <Field label="Description (optional)" inputRef={descriptionRef} value={description} onChangeText={setDescription} max={DESCRIPTION_MAX} placeholder="What is this playlist for?" multiline editable={!busy} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt }}>
          <VisibilityIcon size={20} color={colors.textSecondary} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">Make public</Text>
            <Text variant="caption" color="textSecondary">
              {isPublic ? 'Anyone on Blac can find it in search.' : 'Only you can see it.'}
            </Text>
          </View>
          <Switch
            value={isPublic}
            onValueChange={(v) => {
              haptics.select();
              Keyboard.dismiss();
              setIsPublic(v);
            }}
            disabled={busy}
            accessibilityLabel="Make public"
            trackColor={{ false: colors.borderStrong, true: colors.accent }}
            ios_backgroundColor={colors.borderStrong}
          />
        </View>

        {error ? (
          <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        {playlist ? (
          <Pressable onPress={confirmDelete} disabled={busy} accessibilityRole="button" style={{ alignItems: 'center', padding: 10 }}>
            <Text variant="bodyStrong" color="danger">
              Delete playlist
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The sheet to make a playlist, or (with `playlist`) to edit or delete one. It starts afresh every time it opens. */
export function PlaylistFormSheet({
  visible,
  onClose,
  playlist,
  onDone,
  onDeleted,
}: {
  visible: boolean;
  onClose: () => void;
  playlist?: Playlist;
  onDone?: (playlist: Playlist) => void;
  onDeleted?: () => void;
}) {
  const close = (after?: () => void) => {
    onClose();
    if (after) setTimeout(after, SLIDE_MS);
  };
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => close()}>
      <PlaylistForm playlist={playlist} close={close} onDone={onDone} onDeleted={onDeleted} />
    </Modal>
  );
}
