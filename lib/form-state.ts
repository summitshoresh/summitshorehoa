import type { z } from "zod";

export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Returned so a rejected form keeps what was typed. Never includes passwords. */
  values?: Record<string, string>;
  /** Shown once, straight after an invitation is created. */
  link?: string;
};

export function invalid(error: z.ZodError, values?: Record<string, string>): FormState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) (fieldErrors[String(issue.path[0])] ??= []).push(issue.message);
  return { error: "Check the highlighted fields.", fieldErrors, values };
}

export function textValues(form: FormData, names: string[]) {
  return Object.fromEntries(names.map((name) => [name, String(form.get(name) ?? "")]));
}
