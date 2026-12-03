import SignInForm from "@/components/auth/SignInForm";
import { Metadata } from "next";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: "Sign in",
  description: `HCG Hospitals · ${APP_NAME}`,
};

export default function SignIn() {
  return <SignInForm />;
}
