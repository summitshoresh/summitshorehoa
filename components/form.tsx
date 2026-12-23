"use client";

import { useFormStatus } from "react-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

type FieldProps = { name: string; label: string; hint?: string; state: FormState };

function describe({ name, hint, state }: FieldProps) {
  const errors = state.fieldErrors?.[name];
  const ids = [hint && `${name}-hint`, errors && `${name}-error`].filter(Boolean).join(" ");
  return { errors, aria: { "aria-invalid": errors ? true : undefined, "aria-describedby": ids || undefined } };
}

function FieldFrame({ children, ...field }: FieldProps & { children: React.ReactNode }) {
  const { errors } = describe(field);
  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>{field.label}</Label>
      {children}
      {field.hint && <p id={`${field.name}-hint`} className="text-sm text-muted-foreground">{field.hint}</p>}
      {errors && <p id={`${field.name}-error`} className="text-sm text-destructive">{errors.join(" ")}</p>}
    </div>
  );
}

export function TextField({ name, label, hint, state, defaultValue, ...input }: FieldProps & React.ComponentProps<"input">) {
  const field = { name, label, hint, state };
  return (
    <FieldFrame {...field}>
      <Input id={name} name={name} className="h-10 bg-card" {...(input.value === undefined && { defaultValue: state.values?.[name] ?? defaultValue })} {...describe(field).aria} {...input} />
    </FieldFrame>
  );
}

export function TextAreaField({ name, label, hint, state, defaultValue, ...textarea }: FieldProps & React.ComponentProps<"textarea">) {
  const field = { name, label, hint, state };
  return (
    <FieldFrame {...field}>
      <textarea
        id={name}
        name={name}
        className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
        defaultValue={state.values?.[name] ?? defaultValue}
        {...describe(field).aria}
        {...textarea}
      />
    </FieldFrame>
  );
}

export const selectClass =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm";

export function SelectField({ name, label, hint, state, defaultValue, options }: FieldProps & {
  defaultValue?: string;
  options: { value: string; label: string }[];
}) {
  const field = { name, label, hint, state };
  const value = state.values?.[name] ?? defaultValue;
  return (
    <FieldFrame {...field}>
      {/* The key applies a returned value after React resets the form. */}
      <select key={value} id={name} name={name} className={selectClass} defaultValue={value} {...describe(field).aria}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </FieldFrame>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  return (
    <div aria-live="polite" className="empty:mb-0">
      {(state.error || state.success) && (
        <Alert variant={state.error ? "destructive" : "default"} className={cn(!state.error && "border-primary/30 bg-secondary")}>
          <AlertDescription>{state.error ?? state.success}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

export function SubmitButton({ children, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return <Button type="submit" size="lg" disabled={pending} {...props}>{pending ? "Please wait…" : children}</Button>;
}
