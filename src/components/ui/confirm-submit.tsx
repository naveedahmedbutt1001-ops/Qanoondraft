"use client";
import { useState } from "react";
import { Button, type ButtonProps } from "./button";

/** Two-step submit button: first click asks, second click submits. No browser dialogs. */
export function ConfirmSubmit({ message, children, ...props }: ButtonProps & { message: string }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return <Button type="button" variant="ghost" {...props} onClick={() => setArmed(true)}>{children}</Button>;
  }
  return (
    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <p>{message}</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="bg-red-700 hover:bg-red-800">Confirm</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setArmed(false)}>Cancel</Button>
      </div>
    </div>
  );
}
