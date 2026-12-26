"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUp, ChevronRight } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import type { AssistantModel } from "@/lib/assistant-model";
import { assistantModel, modelToUse } from "@/lib/assistant-model";
import { profilePath } from "@/lib/profile-path";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";

import { cn } from "@tutly/utils";

import type { Exchange } from "./history";
import { contextOf, foundWords, problemOf } from "./history";

const MarkdownPreview = dynamic(() => import("@/components/MarkdownPreview"), {
  loading: () => <Waiting />,
});

const QUESTIONS = [
  "Which assignments were added last?",
  "How many students are in each of my courses?",
  "Who are the mentors in my course?",
  "How many hand-ins has the newest assignment?",
];
const NO_KEY = "No Gemini API key";

/** Questions in plain words about the own courses. It only reads. */
export function Assistant() {
  useHeading("Assistant");
  const models = api.aiQuery.getAvailableModels.useQuery(undefined, {
    staleTime: Infinity,
  });
  return (
    <div className="mx-auto h-full max-w-[73.5rem]">
      <h1 className="text-title mb-3 md:sr-only">Assistant</h1>
      {models.data?.error?.includes(NO_KEY) ? (
        <NoKey />
      ) : (
        <Conversation models={models.data?.models ?? []} />
      )}
    </div>
  );
}

const NoKey = () => (
  <EmptyState
    thing="speech"
    title="The assistant needs a key first"
    action={
      <Button asChild>
        <Link href="/integrations">Open integrations</Link>
      </Button>
    }
  >
    It answers questions about your courses with a Gemini key of your own.
  </EmptyState>
);

function Conversation({ models }: { models: AssistantModel[] }) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const { mutateAsync, isPending } =
    api.aiQuery.executeAIQueryCombined.useMutation({
      // It is said in the conversation.
      onError: () => undefined,
    });

  const ask = async (question: string, id = exchanges.length) => {
    const before = exchanges.slice(0, id);
    const answered = (result: Partial<Exchange>) =>
      setExchanges([...before, { ...EMPTY, id, question, ...result }]);
    answered({});
    try {
      const result = await mutateAsync({
        userQuery: question,
        previousContext: contextOf(before) || undefined,
        selectedModel: modelToUse(models, assistantModel.get())?.name,
      });
      const query = result.query ?? null;
      if (!result.ok) {
        answered({ query, error: problemOf(result.error) });
        return;
      }
      const { data } = result;
      answered({
        query,
        answer: result.response ?? "Here is what I found.",
        found: Array.isArray(data) ? data.length : null,
      });
    } catch {
      answered({ error: problemOf() });
    }
  };

  return (
    // As high as the window. Only the answers scroll.
    <div className="-mb-10 flex h-[calc(100%+2.5rem)] flex-col max-md:-mb-4 max-md:h-[calc(100%-1.75rem)] lg:pr-[23rem]">
      {/* Turned around, so it starts at the end and stays there. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
        <div className="flex grow flex-col gap-8 pt-1 pb-6">
          {exchanges.length === 0 && (
            <Start onAsk={(question) => void ask(question)} />
          )}
          {exchanges.map((exchange) => (
            <ExchangeView
              key={exchange.id}
              exchange={exchange}
              onRetry={() => void ask(exchange.question, exchange.id)}
              onAsk={(question) => void ask(question)}
            />
          ))}
        </div>
      </div>
      <AskField isBusy={isPending} onAsk={(question) => void ask(question)} />
      <p className="text-muted-foreground px-1.5 pt-2.5 pb-1 text-[0.8125rem] text-balance">
        Your question and what it finds go to Google, with your key. It can be
        wrong, check numbers that matter.
      </p>
    </div>
  );
}

const EMPTY: Omit<Exchange, "id" | "question"> = {
  answer: null,
  query: null,
  found: null,
  error: null,
};

function Start({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <div className="grid grow content-center justify-items-center px-2 py-6 text-center">
      <img
        src="/figures/things/speech.webp"
        alt=""
        width={88}
        height={88}
        className="size-22"
      />
      <h2 className="mt-4 text-2xl font-[650] tracking-[-0.03em]">
        Ask about your courses
      </h2>
      <p className="text-muted-foreground mt-1 max-w-100 text-balance">
        Students, assignments and marks. The assistant only reads and never
        changes anything.
      </p>
      <Questions onAsk={onAsk} className="mt-5 justify-center" />
    </div>
  );
}

function Questions({
  onAsk,
  count = QUESTIONS.length,
  className,
}: {
  onAsk: (question: string) => void;
  count?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {QUESTIONS.slice(0, count).map((question) => (
        <Button
          key={question}
          variant="secondary"
          size="sm"
          className="h-auto min-h-9 max-w-full py-1.5 whitespace-normal"
          onClick={() => onAsk(question)}
        >
          {question}
        </Button>
      ))}
    </div>
  );
}

function ExchangeView({
  exchange: { question, answer, query, found, error },
  onRetry,
  onAsk,
}: {
  exchange: Exchange;
  onRetry: () => void;
  onAsk: (question: string) => void;
}) {
  return (
    <section aria-label={question} className="flex flex-col gap-3">
      <p className="bg-soft max-w-[85%] self-end rounded-[1rem_0.375rem_1rem_1rem] px-3.5 py-2.25 break-words whitespace-pre-wrap">
        {question}
      </p>
      <div aria-live="polite" className="min-w-0">
        {error ? (
          <div role="alert">
            <p>
              {error.words}{" "}
              {error.canRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="cursor-pointer font-semibold underline-offset-3 hover:underline"
                >
                  Try again
                </button>
              )}
            </p>
            {!error.canRetry && (
              <Questions onAsk={onAsk} count={3} className="mt-3" />
            )}
          </div>
        ) : answer === null ? (
          <Waiting />
        ) : (
          <MarkdownPreview
            content={withProfiles(answer)}
            isAnswer
            fontSize="text-base"
            className={ANSWER}
          />
        )}
        {query && (answer ?? error) && (
          <details className="group text-muted-foreground mt-3 text-[0.84375rem]">
            <summary className="hover:text-foreground flex w-fit cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">
              <ChevronRight
                className="size-4 transition-transform duration-150 group-open:rotate-90"
                aria-hidden
              />
              How this was found
              {found !== null && `, ${foundWords(found)}`}
            </summary>
            <pre className="bg-panel mt-2 overflow-x-auto rounded-xl p-3.5 font-mono text-xs leading-[1.5]">
              {query}
            </pre>
          </details>
        )}
      </div>
    </section>
  );
}

/** The phone app shows a profile at an address of its own. */
const withProfiles = (answer: string) =>
  answer.replace(
    /\]\(\/u\/([^)]+)\)/g,
    (_, username: string) => `](${profilePath(decodeURIComponent(username))})`,
  );

/** Tables like everywhere else: lines between the rows, and no boxes. */
const ANSWER =
  "overflow-x-auto [&_.wmde-markdown_table]:rounded-none! [&_.wmde-markdown_table]:border-0! [&_.wmde-markdown_td]:border-0! [&_.wmde-markdown_td]:border-t! [&_.wmde-markdown_td]:border-line! [&_.wmde-markdown_td]:py-2.5! [&_.wmde-markdown_td]:pr-8! [&_.wmde-markdown_td]:pl-0! [&_.wmde-markdown_th]:border-0! [&_.wmde-markdown_th]:pr-8! [&_.wmde-markdown_th]:pl-0! [&_.wmde-markdown_th:not([style])]:text-left! [&_.wmde-markdown_table]:w-auto! [&_.wmde-markdown_a]:font-medium! [&_.wmde-markdown_a]:text-foreground! [&_.wmde-markdown_a]:underline! [&_.wmde-markdown_a]:underline-offset-3! [&_.wmde-markdown_th]:text-muted-foreground! [&_.wmde-markdown_th]:font-medium! [&_.wmde-markdown_tr]:border-0! [&_.wmde-markdown_tr]:bg-transparent!";

function Waiting() {
  return (
    <div role="status" className="space-y-2.5 py-1">
      <span className="sr-only">Looking it up</span>
      {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
        <span
          key={width}
          className={`bg-soft block h-4 animate-pulse rounded-md motion-reduce:animate-none ${width}`}
        />
      ))}
    </div>
  );
}

function AskField({
  isBusy,
  onAsk,
}: {
  isBusy: boolean;
  onAsk: (question: string) => void;
}) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const send = () => {
    const question = text.trim();
    if (!question || isBusy) return;
    onAsk(question);
    setText("");
    field.current?.focus();
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="bg-soft focus-within:ring-ring flex min-h-13 shrink-0 items-end rounded-[1.625rem] p-2 focus-within:ring-2"
    >
      <textarea
        ref={field}
        rows={1}
        value={text}
        maxLength={2_000}
        aria-label="Your question"
        placeholder="Ask about your courses"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            send();
          }
        }}
        className="placeholder:text-muted-foreground field-sizing-content max-h-40 min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 leading-6 outline-none! max-md:text-base"
      />
      <button
        type="submit"
        disabled={!text.trim() || isBusy}
        aria-label="Ask"
        className="bg-primary text-primary-foreground grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 disabled:cursor-default disabled:opacity-35"
      >
        <ArrowUp className="size-4.5" aria-hidden />
      </button>
    </form>
  );
}
