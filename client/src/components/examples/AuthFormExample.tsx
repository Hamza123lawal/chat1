import { AuthForm } from "../AuthForm";

export default function AuthFormExample() {
  return (
    <AuthForm 
      onLogin={(username) => console.log("Login with:", username)} 
      isLoading={false}
    />
  );
}
