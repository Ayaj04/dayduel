import { useSession } from '../src/hooks/useSession';
import { PasswordEmail } from '../src/components/PasswordEmail';
export default function Password() {
  return <PasswordEmail initialEmail={useSession().session?.user.email ?? ''} />;
}
