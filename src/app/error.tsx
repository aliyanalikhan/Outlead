"use client";

import { StatusScreen } from "@/components/brand/status-screen";

export default function ErrorPage() {
  return (
    <StatusScreen
      title="Something went wrong"
      body="Something went wrong on our side. Please try again in a moment. If it keeps happening, email business@designkhan.com."
    />
  );
}
