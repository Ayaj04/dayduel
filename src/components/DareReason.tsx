import { View } from 'react-native';
import { explainDareReason, type DareReasonSummary } from '../lib/dareReasons';
import { prettyDate } from '../lib/dates';
import { colors } from '../theme/tokens';
import { T } from './ui';

export function DareReason({
  sourceDate,
  summary,
  loading = false,
  failed = false,
  label = 'WHY THIS DARE',
}: {
  sourceDate: string;
  summary?: DareReasonSummary;
  loading?: boolean;
  failed?: boolean;
  label?: string;
}) {
  const reason = explainDareReason(summary);
  return (
    <View
      style={{
        gap: 5,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceHigh,
      }}
    >
      <T variant="caption" color={colors.primaryLight}>
        {label}
      </T>
      <T color={colors.text}>
        {loading
          ? 'Checking your goal results...'
          : failed
            ? 'Could not load the reason right now.'
            : `${reason.headline} on ${prettyDate(sourceDate, 'd MMM yyyy')}.`}
      </T>
      {!loading && !failed
        ? reason.details.map((detail, index) => (
            <T key={`${index}:${detail}`} variant="caption" color={colors.textMuted}>
              {detail}
            </T>
          ))
        : null}
    </View>
  );
}
