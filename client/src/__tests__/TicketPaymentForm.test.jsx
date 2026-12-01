import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { loadStripe } from '@stripe/stripe-js/pure';
import TicketPaymentForm from '../components/TicketPaymentForm';
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: vi.fn() }));
afterEach(cleanup);

it.each([true, false])('only registers a Stripe-confirmed ticket (success: %s)', async success => {
  const element = { mount: vi.fn(), destroy: vi.fn(), on: (event, fn) => { if (event === 'ready') fn(); } };
  const confirmCardPayment = vi.fn().mockResolvedValue(success
    ? { paymentIntent: { id: 'pi_example', status: 'succeeded' } }
    : { error: { message: 'Card declined' } });
  loadStripe.mockResolvedValue({ elements: () => ({ create: () => element }), confirmCardPayment });
  const onRegister = vi.fn();
  render(<TicketPaymentForm order={{ stripeActive: true, clientSecret: 'fixture', publishableKey: 'pk_test_example', paymentId: 'pi_example', displayAmount: '$20' }} name="Demo" onRegister={onRegister} onCancel={vi.fn()} onBusy={vi.fn()} />);
  const pay = screen.getByRole('button', { name: 'Pay $20' });
  await waitFor(() => expect(pay.disabled).toBe(false));
  fireEvent.click(pay);
  await waitFor(() => expect(confirmCardPayment).toHaveBeenCalledWith('fixture', {
    payment_method: { card: element, billing_details: { name: 'Demo' } },
  }));
  if (success) await waitFor(() => expect(onRegister).toHaveBeenCalledWith('pi_example'));
  else { expect((await screen.findByRole('alert')).textContent).toBe('Card declined'); expect(onRegister).not.toHaveBeenCalled(); }
});
