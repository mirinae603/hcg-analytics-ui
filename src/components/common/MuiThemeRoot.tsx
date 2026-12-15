"use client";
// Gives every MUI component in the app HCG's theme (lib/muiTheme). The app is light only, by HCG's
// decision, so there is no theme switch.
import React from "react";
import { ThemeProvider } from "@mui/material/styles";
import { muiTheme } from "@/lib/muiTheme";

export default function MuiThemeRoot({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>;
}
