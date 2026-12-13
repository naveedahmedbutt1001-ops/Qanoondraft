"use client";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { updateProfile, type ProfileState } from "./actions";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label } from "@/components/ui/primitives";

export function ProfileForm({ initial }: { initial: { full_name: string; phone: string; preferred_language: string } }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, {});
  return (
    <form action={action} className="mt-6 space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">Saved.</Alert>}
      <div><Label htmlFor="full_name">Full name</Label><Input id="full_name" name="full_name" defaultValue={initial.full_name} required /></div>
      <div><Label htmlFor="phone">Mobile number (optional)</Label><Input id="phone" name="phone" defaultValue={initial.phone} placeholder="0300-1234567" inputMode="tel" /></div>
      <div>
        <Label htmlFor="preferred_language">Default document language</Label>
        <select id="preferred_language" name="preferred_language" defaultValue={initial.preferred_language} className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm">
          <option value="en">English</option><option value="ur">اردو (Urdu)</option>
        </select>
      </div>
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save changes</Button>
    </form>
  );
}
