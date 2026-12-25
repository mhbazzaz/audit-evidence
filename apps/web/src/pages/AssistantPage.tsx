import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorText, PageHeader } from '../components/ui';
import { IconAssistant, IconSend } from '../components/icons';
import { useI18n } from '../i18n/I18nProvider';

type Citation = { documentTitle: string; page: number | null; chunkIndex: number; excerpt: string };
type Answer = { answer: string; citations: Citation[]; sufficient: boolean };
type Turn = { id: string; role: 'user' | 'assistant'; text: string; citations?: Citation[]; sufficient?: boolean };

export function AssistantPage() {
  const { t, formatPlain } = useI18n();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activeCitations, setActiveCitations] = useState<Citation[]>([]);
  const [controlId, setControlId] = useState('');
  const [question, setQuestion] = useState('');
  const threadRef = useRef<HTMLDivElement>(null);
  const controls = useQuery({
    queryKey: ['controls'],
    queryFn: () => api<{ items: Array<{ id: string; code: string; title: string }> }>('/controls?pageSize=100'),
  });
  const ask = useMutation({
    mutationFn: (body: { question: string; controlId?: string }) =>
      api<Answer>('/ai/ask', { method: 'POST', body: JSON.stringify(body) }),
  });

  const prompts = useMemo(() => {
    const selected = controls.data?.items.find((item) => item.id === controlId);
    if (selected) {
      return [t('promptCovered', { code: selected.code }), t('promptSupport', { title: selected.title })];
    }
    return [t('promptPolicy'), t('promptGaps')];
  }, [controlId, controls.data?.items, t]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
  }, [turns, ask.isPending]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || ask.isPending) return;
    const userTurn: Turn = { id: `user-${crypto.randomUUID()}`, role: 'user', text: trimmed };
    setTurns((current) => [...current, userTurn]);
    setQuestion('');
    try {
      const result = await ask.mutateAsync({ question: trimmed, controlId: controlId || undefined });
      setTurns((current) => [
        ...current,
        {
          id: `assistant-${crypto.randomUUID()}`,
          role: 'assistant',
          text: result.answer,
          citations: result.citations,
          sufficient: result.sufficient,
        },
      ]);
      setActiveCitations(result.citations);
    } catch {
      setTurns((current) => [
        ...current,
        { id: `assistant-${Date.now()}`, role: 'assistant', text: t('assistantFailed') },
      ]);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(question);
  }

  function onQuestionKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send(question);
    }
  }

  return (
    <div className="assistant-page register-workspace">
      <PageHeader title={t('assistantTitle')} scope={t('assistantScope')} />
      <div className="chat-shell">
        <section className="chat-main">
          <div className="chat-head">
            <span className="chat-avatar">
              <IconAssistant />
            </span>
            <div>
              <p className="font-[600]">{t('deskChat')}</p>
              <p className="text-[13px] text-[var(--muted)]">{t('askSources')}</p>
            </div>
          </div>
          <div className="chat-thread" ref={threadRef}>
            {turns.length === 0 ? (
              <div className="chat-empty">
                <p className="chat-empty-title">{t('askFromDesk')}</p>
                <p>{t('assistantHint')}</p>
                <div className="chat-empty-prompts">
                  {prompts.map((prompt) => (
                    <button key={prompt} type="button" onClick={() => void send(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {turns.map((turn) =>
              turn.role === 'user' ? (
                <div key={turn.id} className="bubble bubble-user">
                  <span className="bubble-role">
                    <span className="chat-avatar">Y</span>
                    {t('you')}
                  </span>
                  <p>{turn.text}</p>
                </div>
              ) : (
                <article key={turn.id} className="bubble bubble-assistant">
                  <span className="bubble-role">
                    <span className="chat-avatar">
                      <IconAssistant />
                    </span>
                    {t('assistant')}
                  </span>
                  <p>{turn.text}</p>
                  {turn.sufficient === false ? <p className="chat-note">{t('insufficientNote')}</p> : null}
                </article>
              ),
            )}
            {ask.isPending ? (
              <p className="chat-pending" role="status">
                {t('readingEvidence')}
              </p>
            ) : null}
          </div>
          <form onSubmit={onSubmit} className="chat-composer">
            <div className="chat-composer-tools">
              <label htmlFor="controlId">{t('controlContext')}</label>
              <select id="controlId" name="controlId" className="field" value={controlId} onChange={(event) => setControlId(event.target.value)}>
                <option value="">{t('allEvidence')}</option>
                {controls.data?.items.map((control) => (
                  <option key={control.id} value={control.id}>
                    {control.code} {control.title}
                  </option>
                ))}
              </select>
            </div>
            {turns.length > 0 ? (
              <div className="prompt-row">
                {prompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => setQuestion(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="question-box">
              <label htmlFor="question">{t('question')}</label>
              <textarea
                id="question"
                name="question"
                required
                className="field"
                placeholder={t('questionPlaceholder')}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={onQuestionKey}
              />
              <div className="question-box-foot">
                <p className="text-[13px] text-[var(--muted)]">{t('enterHint')}</p>
                <button className="btn-primary" type="submit" disabled={ask.isPending}>
                  <IconSend />
                  {ask.isPending ? t('readingEvidence') : t('askAssistant')}
                </button>
              </div>
            </div>
            <ErrorText error={ask.error} />
          </form>
        </section>
        <aside className="citation-pane">
          <h3>{t('citations')}</h3>
          {activeCitations.length === 0 ? <p className="mt-2 text-[var(--muted)]">{t('citationsEmpty')}</p> : null}
          <ol className="citation-list">
            {activeCitations.map((citation, index) => (
              <li key={`${citation.documentTitle}-${citation.chunkIndex}-${citation.excerpt.slice(0, 24)}`} className="citation-card">
                <p className="citation-index measured">[{formatPlain(index + 1)}]</p>
                <p className="font-[500]">
                  {t('citationLine', {
                    title: citation.documentTitle,
                    page: citation.page ? t('pageN', { page: formatPlain(citation.page) }) : '',
                    chunk: formatPlain(citation.chunkIndex),
                  })}
                </p>
                <p className="text-[var(--muted)]">{citation.excerpt}</p>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
