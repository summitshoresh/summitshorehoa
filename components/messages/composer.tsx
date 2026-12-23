"use client";

import { FileText, Paperclip, SendHorizontal, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteDraft, prepareUploads, saveDraft, sendMessage } from "@/app/(portal)/messages/actions";
import { FormMessage } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ACCEPT, fileProblem, formatBytes, MAX_FILES, mimeFor } from "@/lib/attachments/rules";
import { optimizeImage } from "@/lib/images/optimize";
import type { FormState } from "@/lib/form-state";
import type { ComposeStart } from "@/lib/queries/messages";
import { cn } from "@/lib/utils";
import { type Recipient, RecipientPicker } from "./recipient-picker";

const AUTOSAVE_MS = 1000;
type Props = { threadId: string; to: string } | { recipients: Recipient[]; start: ComposeStart };

async function upload(files: File[]): Promise<{ ids: string[] } | { error: string }> {
  if (!files.length) return { ids: [] };
  const prepared = await prepareUploads(files.map(({ name, size }) => ({ name, size })));
  if ("error" in prepared) return prepared;
  const responses = await Promise.all(prepared.uploads.map((target, index) =>
    fetch(target.url, { method: "PUT", headers: { "content-type": target.contentType }, body: files[index] })));
  return responses.every((response) => response.ok)
    ? { ids: prepared.uploads.map((target) => target.id) }
    : { error: "A file could not be uploaded. Please try again." };
}

/** Saves one after another, so a slow save can never overwrite or outlive a newer one. */
function useDraft(initialId: string | undefined) {
  const id = useRef(initialId);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const waiting = useRef<Parameters<typeof saveDraft>[1]>(undefined);
  const [status, setStatus] = useState("");

  function flush() {
    clearTimeout(timer.current);
    const content = waiting.current;
    waiting.current = undefined;
    if (!content) return;
    queue.current = queue.current.then(async () => {
      try {
        const result = await saveDraft(id.current ?? null, content);
        if (result.id) id.current = result.id;
        setStatus(result.error ?? "Draft saved");
      } catch {
        setStatus("Draft not saved");
      }
    });
  }
  function change(content: Parameters<typeof saveDraft>[1]) {
    waiting.current = content;
    setStatus("Saving draft…");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_MS);
  }
  /** Stops saving and waits for any save in progress. */
  async function settle() {
    clearTimeout(timer.current);
    waiting.current = undefined;
    await queue.current;
    return id.current;
  }
  // Leaving the page saves the last few words.
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; });
  useEffect(() => () => flushRef.current(), []);
  return { change, settle, status, setStatus };
}

export function Composer(props: Props) {
  const reply = "threadId" in props;
  const start = reply ? undefined : props.start;
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<FormState>({});
  const [recipient, setRecipient] = useState(start?.recipientId ?? "");
  const [subject, setSubject] = useState(start?.subject ?? "");
  const [body, setBody] = useState(start?.body ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [forwarded, setForwarded] = useState(start?.forwarded ?? []);
  const [dragging, setDragging] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [pending, startTransition] = useTransition();
  const draft = useDraft(start?.draftId);
  const total = files.length + forwarded.length;

  function edit(changes: { recipient?: string; subject?: string; body?: string }) {
    const next = { recipient, subject, body, ...changes };
    setRecipient(next.recipient);
    setSubject(next.subject);
    setBody(next.body);
    if (!reply) draft.change({ recipient_id: next.recipient, subject: next.subject, body: next.body });
  }

  async function addFiles(chosen: File[]) {
    if (!chosen.length || preparing || pending) return;
    if (total + chosen.length > MAX_FILES) return setState({ error: `You can attach up to ${MAX_FILES} files.` });
    // Sizes are checked after optimizing, so a large photo can still fit the limit.
    let ready = chosen;
    if (chosen.every((file) => mimeFor(file.name))) {
      setPreparing(true);
      ready = await Promise.all(chosen.map(optimizeImage));
      setPreparing(false);
    }
    const problem = ready.map(fileProblem).find(Boolean);
    setState(problem ? { error: problem } : {});
    if (!problem) setFiles((current) => [...current, ...ready]);
  }

  function send() {
    if (pending || preparing) return;
    startTransition(async () => {
      try {
        const draftId = reply ? undefined : await draft.settle();
        const uploaded = await upload(files);
        if ("error" in uploaded) return setState(uploaded);
        const result = await sendMessage({
          ...(reply ? { thread_id: props.threadId } : { recipient_id: recipient, subject }),
          body, attachmentIds: uploaded.ids, forwardedIds: forwarded.map((file) => file.id), draftId,
        });
        setState(result);
        if (!result.threadId) return;
        setFiles([]);
        setBody("");
        if (!reply) router.push(`/messages/${result.threadId}?folder=sent`);
      } catch {
        setState({ error: "The message could not be sent. Check your connection and try again." });
      }
    });
  }

  function discard() {
    startTransition(async () => {
      const id = await draft.settle();
      if (id) await deleteDraft(id);
      router.push("/messages");
    });
  }

  const remove = (label: string, action: () => void) => (
    <button type="button" disabled={pending} aria-label={`Remove ${label}`} onClick={action} className="rounded p-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><X className="size-3.5" /></button>
  );
  const chip = "flex max-w-full items-center gap-2 rounded-md border bg-card py-1 pr-1 pl-2.5 text-sm";

  return (
    <form
      noValidate
      onSubmit={(event) => { event.preventDefault(); send(); }}
      onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); send(); } }}
      onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles([...event.dataTransfer.files]); }}
      className={cn("relative flex flex-col bg-card", reply ? "rounded-lg border" : "min-h-full")}
    >
      {dragging && <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-card/90 font-medium text-primary">Drop files to attach them</div>}
      {reply ? <p className="border-b px-4 py-2.5 text-sm text-muted-foreground">Reply to <span className="text-foreground">{props.to}</span></p> : (
        <>
          <RecipientPicker people={props.recipients} value={recipient} onChange={(value) => edit({ recipient: value })} error={state.fieldErrors?.recipient_id?.[0]} />
          <div className="grid grid-cols-[4.5rem_1fr] items-center border-b px-4 py-2 sm:px-6">
            <Label htmlFor="subject" className="text-muted-foreground">Subject</Label>
            <div>
              <Input id="subject" name="subject" value={subject} maxLength={200} autoComplete="off" aria-invalid={state.fieldErrors?.subject ? true : undefined}
                aria-describedby={state.fieldErrors?.subject ? "subject-error" : undefined} onChange={(event) => edit({ subject: event.target.value })} className="border-0 px-1 font-medium shadow-none focus-visible:ring-0" />
              {state.fieldErrors?.subject && <p id="subject-error" className="px-1 text-sm text-destructive">{state.fieldErrors.subject[0]}</p>}
            </div>
          </div>
        </>
      )}
      <textarea id="message-body" name="body" aria-label="Message" value={body} maxLength={10_000} rows={reply ? 5 : 12} placeholder="Write your message" onChange={(event) => edit({ body: event.target.value })}
        onPaste={(event) => { const pasted = [...event.clipboardData.files]; if (pasted.length) { event.preventDefault(); addFiles(pasted); } }}
        className={cn("w-full flex-1 resize-none bg-transparent py-4 text-base leading-relaxed outline-none placeholder:text-muted-foreground md:text-sm", reply ? "px-4" : "px-5 sm:px-7")} />
      {total > 0 && (
        <ul aria-label="Attached files" className="flex flex-wrap gap-2 px-4 pb-4 sm:px-6">
          {forwarded.map((file) => (
            <li key={file.id} className={chip}><FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="truncate">{file.file_name}</span>{remove(file.file_name, () => setForwarded(forwarded.filter((item) => item.id !== file.id)))}</li>
          ))}
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className={chip}><FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="truncate">{file.name}</span><span className="shrink-0 text-muted-foreground">{formatBytes(file.size)}</span>{remove(file.name, () => setFiles(files.filter((_, i) => i !== index)))}</li>
          ))}
        </ul>
      )}
      <div className="px-4 empty:hidden sm:px-6">{state.error && <div className="pb-4"><FormMessage state={state} /></div>}</div>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3 sm:px-6">
        <Button type="submit" size="lg" disabled={pending || preparing} title="Send (Ctrl+Enter)"><SendHorizontal /> {pending ? "Sending…" : "Send"}</Button>
        <Button type="button" variant="ghost" size="lg" disabled={pending || preparing || total >= MAX_FILES} title={`Images, PDF, Word, Excel or text. Up to ${MAX_FILES} files, 10 MB each.`} onClick={() => picker.current?.click()}><Paperclip /> {preparing ? "Preparing…" : "Attach"}</Button>
        <input ref={picker} type="file" multiple accept={ACCEPT} hidden aria-label="Files" onChange={(event) => { addFiles([...(event.target.files ?? [])]); event.target.value = ""; }} />
        {!reply && (
          <>
            <span role="status" className="ml-auto text-sm text-muted-foreground">{draft.status}</span>
            <Button type="button" variant="ghost" size="icon-lg" disabled={pending} aria-label="Discard draft" title="Discard draft" onClick={discard}><Trash2 /></Button>
          </>
        )}
      </div>
    </form>
  );
}
