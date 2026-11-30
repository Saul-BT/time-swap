"use client";

import { Button } from "@mui/material";
import { useTransition } from "react";
import { resync } from "@/app/(site)/[lang]/home/actions";

export type ResyncButtonProps = { label: string };

export default function ResyncButton({ label }: ResyncButtonProps) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="outlined"
      size="small"
      loading={pending}
      onClick={() => startTransition(() => resync())}
    >
      {label}
    </Button>
  );
}
