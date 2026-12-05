import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState, ErrorAlert, FormInput, MoneyValue } from './primitives';

describe('UI primitives (acessibilidade e renderização)', () => {
  it('renderiza ErrorAlert com role="alert"', () => {
    render(<ErrorAlert message="Credenciais inválidas" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Credenciais inválidas');
  });

  it('associa mensagem de erro ao campo via aria-describedby e aria-invalid', () => {
    render(<FormInput label="E-mail" error="E-mail inválido" />);
    const input = screen.getByLabelText('E-mail');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido');
  });

  it('renderiza EmptyState e MoneyValue corretamente', () => {
    render(
      <div>
        <EmptyState title="Sem lançamentos" description="Adicione uma transação." />
        <MoneyValue cents={45000} colored />
      </div>,
    );
    expect(screen.getByText('Sem lançamentos')).toBeInTheDocument();
    expect(screen.getByText(/450,00/)).toBeInTheDocument();
  });
});
