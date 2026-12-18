import { Pressable } from 'react-native';
import { Flag } from 'lucide-react-native';
import { USES_BACKEND } from '@/api/blac/config';
import { ApiError } from '@/api/blac/http';
import { REPORT_REASONS, sendReport, type ReportTarget } from '@/api/blac/reports';
import { useTheme } from '@/theme';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';
import { chooseOne } from './SettingsList';
import { Text } from './Text';

/** Asks why, then tells the Blac team. */
export function useReport() {
  const { isDark } = useTheme();
  return (targetType: ReportTarget, targetId: string, what: string) => {
    haptics.select();
    chooseOne({
      title: `Report ${what}`,
      message: 'Why are you reporting this? The Blac team will look at it.',
      options: REPORT_REASONS,
      isDark,
      onSelect: (reason) => {
        sendReport(targetType, targetId, reason).then(
          () => {
            haptics.success();
            Alert.alert('Thanks for telling us', 'The Blac team will look into it.');
          },
          (e) => {
            haptics.error();
            const status = e instanceof ApiError ? e.status : 0;
            Alert.alert(
              "Couldn't send your report",
              status === 429 ? "You've sent a lot of reports today. Try again tomorrow." : status === 404 ? "This isn't available any more." : 'Check your connection and try again.',
            );
          },
        );
      },
    });
  };
}

/** A quiet "Report" line at the bottom of an artist or release page. */
export function ReportLink({ targetType, targetId, what }: { targetType: ReportTarget; targetId: string; what: string }) {
  const { colors } = useTheme();
  const report = useReport();
  if (!USES_BACKEND) return null;
  return (
    <Pressable
      onPress={() => report(targetType, targetId, what)}
      accessibilityRole="button"
      accessibilityLabel={`Report ${what}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <Flag size={14} color={colors.textTertiary} />
      <Text variant="caption" color="textTertiary">
        Report
      </Text>
    </Pressable>
  );
}
