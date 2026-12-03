import { Feedback } from './Feedback';

export function ContractFormFeedback({ errors, labels }: {
  errors: object;
  labels: Record<string, string>;
}) {
  const invalid = Object.keys(errors).map((field) => labels[field]).filter(Boolean);
  return invalid.length > 0 ? <Feedback error={new Error(`请检查${invalid.join('、')}。`)} /> : null;
}
