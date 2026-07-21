import { supabase } from "@/integrations/supabase/client";

export interface DraftResult {
  recruiterEmail: string;
  recruiterName: string;
  company: string;
  position: string;
  subject: string;
  body: string;
}

export interface DraftParams {
  context: string;
  resumeUrl: string;
  profile: {
    name: string;
    title?: string;
    email?: string;
    phone?: string;
    location?: string;
  };
  priorDraft?: Partial<DraftResult>;
  feedback?: string;
}

/**
 * Calls the `draft-application` Supabase Edge Function, which runs the LLM
 * server-side (the API key never reaches the browser). Returns a structured
 * draft the admin can review, edit, or ask to revise.
 */
export const draftApplication = async (params: DraftParams): Promise<DraftResult> => {
  const { data, error } = await supabase.functions.invoke("draft-application", {
    body: params,
  });

  if (error) {
    // FunctionsHttpError carries the response body in .context
    let detail = error.message;
    try {
      const body = await (error as any).context?.json?.();
      if (body?.error) detail = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(detail || "Failed to draft the application");
  }

  if (!data?.draft) {
    throw new Error(data?.error || "The model did not return a draft");
  }

  return data.draft as DraftResult;
};
