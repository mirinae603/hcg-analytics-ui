import SignUpForm from "@/components/auth/SignUpForm";
import { Metadata } from "next";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: "Create account",
  description: `HCG Hospitals · ${APP_NAME}`,
};

export default function SignUp() {
  return <SignUpForm />;
}
