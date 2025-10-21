import AuthForm from '@/components/ui/auth/AuthForm';

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <AuthForm type="register" />
    </div>
  );
}