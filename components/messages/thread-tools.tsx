"use client";

import { Ban, Reply } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { markRead, reportMessage, setBlock } from "@/app/(portal)/messages/actions";
import { FormMessage, SubmitButton, TextAreaField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Marking as read runs in the browser, so preloading a link never does it. */
export function MarkRead({ threadId, latest }: { threadId: string; latest: string }) {
  useEffect(() => {
    void markRead(threadId);
  }, [threadId, latest]);
  return null;
}

/** Picks up new messages while the page is visible. */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}

export function ReplyButton() {
  return <Button variant="outline" onClick={() => document.getElementById("message-body")?.focus()}><Reply /> Reply</Button>;
}

export function BlockButton({ userId, name, blocked }: { userId: string; name: string; blocked: boolean }) {
  const [state, action] = useActionState(setBlock, {});
  const form = (
    <form action={action}>
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="blocked" value={String(!blocked)} />
      <SubmitButton variant={blocked ? "outline" : "destructive"} size={blocked ? "default" : "lg"}>{blocked ? "Unblock" : "Block"} {name}</SubmitButton>
    </form>
  );
  if (blocked) return <div className="space-y-2">{form}<FormMessage state={state} /></div>;
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`Block ${name}`} title={`Block ${name}`}><Ban /></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Block {name}?</DialogTitle>
          <DialogDescription>Neither of you will be able to message the other. You can undo this here at any time.</DialogDescription>
        </DialogHeader>
        <FormMessage state={state} />
        {form}
      </DialogContent>
    </Dialog>
  );
}

export function ReportButton({ messageId }: { messageId: string }) {
  const [state, action] = useActionState(reportMessage, {});
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Report this message" className="text-muted-foreground">Report</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this message</DialogTitle>
          <DialogDescription>An administrator will be able to read this message and its files, but not the rest of the conversation. The sender is not told who reported it.</DialogDescription>
        </DialogHeader>
        <FormMessage state={state} />
        {!state.success && (
          <form action={action} noValidate className="space-y-5">
            <input type="hidden" name="message_id" value={messageId} />
            <TextAreaField state={state} name="reason" label="What is wrong with it?" rows={3} />
            <SubmitButton>Send report</SubmitButton>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
