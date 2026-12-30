'use client';

import { useState } from 'react';
import MagneticWord from '@/components/MagneticWord';
import { CONTACT_LIMITS, validateContactField } from '@/lib/contact-validation.mjs';

const STEPS = [
  {
    id: 'date',
    question: 'Quelle est la date de votre mariage ?',
    type: 'date',
    placeholder: 'JJ/MM/AAAA',
    icon: '◈',
  },
  {
    id: 'lieu',
    question: 'Où aura lieu votre mariage ?',
    type: 'text',
    placeholder: 'Ville, château, domaine...',
    icon: '◎',
  },
  {
    id: 'prenoms',
    question: 'Vos prénoms ?',
    type: 'text',
    placeholder: 'Marie & Antoine',
    icon: '◇',
  },
  {
    id: 'email',
    question: 'Votre adresse email ?',
    type: 'email',
    placeholder: 'votre@email.com',
    icon: '◉',
  },
  {
    id: 'message',
    question: 'Racontez-moi votre histoire',
    type: 'textarea',
    placeholder: 'Comment vous êtes-vous rencontrés ? Quelle ambiance imaginez-vous pour votre mariage ?',
    icon: '◈',
  },
];

export default function ContactTunnel() {
  const [step,    setStep]    = useState(0);
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState('');
  const [sent,    setSent]    = useState(false);
  const [error,   setError]   = useState(false);
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [website, setWebsite] = useState('');

  const currentStep = STEPS[step];
  const progress    = ((step) / STEPS.length) * 100;

  const handleNext = (event) => {
    event.preventDefault();
    if (sending) return;
    const validationError = validateContactField(currentStep.id, current);
    setFieldError(validationError || '');
    if (validationError) return;
    const newAnswers = { ...answers, [currentStep.id]: current.trim() };
    setAnswers(newAnswers);

    if (step < STEPS.length - 1) {
      setCurrent(answers[STEPS[step + 1].id] || '');
      setStep(s => s + 1);
    } else {
      handleSubmit(newAnswers);
    }
  };

  const handleSubmit = async (data) => {
    setSending(true);
    setError(false);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, website }),
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success === true) {
        setConfirmationSent(result.confirmationSent === true);
        setSent(true);
      } else {
        if (result.field && Object.hasOwn(CONTACT_LIMITS, result.field)) {
          setStep(STEPS.findIndex(item => item.id === result.field));
          setCurrent(data[result.field] || '');
          setFieldError(result.error || 'Veuillez vérifier ce champ.');
        } else {
          setError(result.error || 'Veuillez réessayer dans quelques instants.');
        }
      }
    } catch {
      setError('La connexion a été interrompue. Si vous avez déjà reçu une confirmation, votre demande a été transmise.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return <TunnelSuccess answers={answers} confirmationSent={confirmationSent} />;
  }

  if (error) {
    return (
      <section className="nr-tunnel nr-tunnel--success">
        <div className="nr-tunnel__body">
          <div className="nr-tunnel__success-icon">✕</div>
          <h3 className="nr-tunnel__success-title">Une erreur est survenue</h3>
          <p className="nr-tunnel__success-text">
            {error} Vous pouvez aussi me contacter directement à{' '}
            <a href="mailto:nerium.photographie@gmail.com">nerium.photographie@gmail.com</a>.
          </p>
          <button className="nr-tunnel__next" onClick={() => setError(false)}>
            Réessayer
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="nr-tunnel">
      <div className="nr-tunnel__progress">
        <div
          className="nr-tunnel__progress-bar"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="nr-tunnel__body">
        <form className="nr-tunnel__step" key={step} onSubmit={handleNext}>

          <p className="nr-tunnel__step-num">
            {step + 1} <span>/ {STEPS.length}</span>
          </p>

          <h3 className="nr-tunnel__question" id="contact-question">
            {currentStep.icon} {currentStep.question}
          </h3>

          {currentStep.type === 'textarea' ? (
            <textarea
              className="nr-tunnel__input nr-tunnel__textarea"
              placeholder={currentStep.placeholder}
              value={current}
              onChange={e => { setCurrent(e.target.value); setFieldError(''); }}
              name={currentStep.id}
              aria-labelledby="contact-question"
              aria-describedby={fieldError ? 'contact-field-error' : undefined}
              aria-invalid={Boolean(fieldError)}
              maxLength={CONTACT_LIMITS[currentStep.id]}
              required
              disabled={sending}
              autoFocus
              rows={4}
            />
          ) : (
            <input
              className="nr-tunnel__input"
              type={currentStep.type}
              placeholder={currentStep.placeholder}
              value={current}
              onChange={e => { setCurrent(e.target.value); setFieldError(''); }}
              name={currentStep.id}
              aria-labelledby="contact-question"
              aria-describedby={fieldError ? 'contact-field-error' : undefined}
              aria-invalid={Boolean(fieldError)}
              maxLength={CONTACT_LIMITS[currentStep.id]}
              required
              disabled={sending}
              autoFocus
            />
          )}

          <input type="text" name="website" value={website} onChange={e => setWebsite(e.target.value)} hidden tabIndex={-1} autoComplete="off" />
          {fieldError && <p id="contact-field-error" role="alert">{fieldError}</p>}

          <button
            className="nr-tunnel__next"
            type="submit"
            disabled={!current.trim() || sending}
          >
            {step < STEPS.length - 1 ? (
              <>Continuer <span className="nr-tunnel__arrow">&rarr;</span></>
            ) : (
              sending ? 'Envoi...' : 'Envoyer ma demande →'
            )}
          </button>

          {step > 0 && (
            <button
              className="nr-tunnel__back"
              type="button"
              disabled={sending}
              onClick={() => {
                setAnswers(previous => ({ ...previous, [currentStep.id]: current }));
                setStep(s => s - 1);
                setCurrent(answers[STEPS[step-1].id] || '');
                setFieldError('');
              }}
            >
              &larr; Retour
            </button>
          )}
        </form>
      </div>

      <p className="nr-tunnel__reassure">
        Réponse sous 48h &middot; Sans engagement &middot; Vos données restent privées
      </p>
    </section>
  );
}

function TunnelSuccess({ answers, confirmationSent }) {
  return (
    <section className="nr-tunnel nr-tunnel--success">
      <div className="nr-tunnel__body">
        <div className="nr-tunnel__success-icon">◈</div>
        <h3 className="nr-tunnel__success-title">
          Merci {answers.prenoms?.split('&')[0]?.trim()}
        </h3>
        <p className="nr-tunnel__success-text">
          Votre message a bien été reçu. Je reviendrai vers vous très prochainement
          pour vous partager mes disponibilités pour votre <MagneticWord>mariage</MagneticWord>
          {answers.lieu ? ` à ${answers.lieu}` : ''}.
        </p>
        <div className="nr-tunnel__success-detail">
          <span>{answers.date}</span>
          <span>{answers.lieu}</span>
        </div>
        <p className="nr-tunnel__success-sub">
          {confirmationSent ? (
            <>Un email de confirmation a été envoyé à <strong>{answers.email}</strong></>
          ) : (
            <>Votre demande a bien été transmise, mais l’e-mail de confirmation n’a pas pu être envoyé. Vous n’avez pas besoin de renvoyer le formulaire.</>
          )}
        </p>
      </div>
    </section>
  );
}
