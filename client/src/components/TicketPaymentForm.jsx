import { useEffect, useRef, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js/pure';
import Button from '../ui/Button';

export default function TicketPaymentForm({ order, name, onRegister, onCancel, onBusy }) {
  const host = useRef(null);
  const sdk = useRef(null);
  const locked = useRef(false);
  const paid = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order.stripeActive) return;
    let active = true;
    let element;
    async function mount() {
      try {
        if (!order.publishableKey || !order.clientSecret) throw new Error('Checkout configuration is incomplete.');
        const stripe = await loadStripe(order.publishableKey);
        if (!active) return;
        if (!stripe) throw new Error('Could not load secure card entry.');
        const elements = stripe.elements();
        element = elements.create('card', { hidePostalCode: true, style: { base: { fontSize: '16px' } } });
        sdk.current = { stripe, element };
        element.on('ready', () => { if (active) setReady(true); });
        element.on('loaderror', () => { if (active) setError('Could not load secure card entry. Reopen checkout and retry.'); });
        element.mount(host.current);
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    mount();
    return () => { active = false; sdk.current = null; element?.destroy(); };
  }, [order]);

  async function submit(e) {
    e.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      if (order.stripeActive && !paid.current) {
        const { stripe, element } = sdk.current;
        const result = await stripe.confirmCardPayment(order.clientSecret, {
          payment_method: { card: element, billing_details: { name: e.currentTarget.elements.cardholder.value } },
        });
        if (result.error) throw new Error(result.error.message);
        if (result.paymentIntent?.status !== 'succeeded' || result.paymentIntent.id !== order.paymentId) {
          throw new Error('Payment is not yet confirmed. Check its status before starting another payment.');
        }
        paid.current = result.paymentIntent.id;
      }
      await onRegister(paid.current || order.paymentId);
    } catch (err) {
      setError(err.message || 'Could not complete checkout.');
    } finally {
      locked.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ padding: 24 }}>
      {order.stripeActive ? <>
        <label htmlFor="ticket-cardholder">Name on card</label>
        <input id="ticket-cardholder" name="cardholder" className="ctl" defaultValue={name} required />
        <div style={{ margin: '16px 0 8px' }}>Card details</div>
        <div ref={host} style={{ border: '1px solid #888', borderRadius: 8, padding: 14 }} />
      </> : <p>Demo checkout. No card is charged.</p>}
      {error && <p role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || (order.stripeActive && !ready)}>
          {busy ? 'Processing…' : paid.current ? 'Finish registration' : 'Pay ' + order.displayAmount}
        </Button>
      </div>
    </form>
  );
}
