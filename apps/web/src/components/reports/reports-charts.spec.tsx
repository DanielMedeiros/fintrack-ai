import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryBreakdownList, DeltaBadge, MonthlyEvolutionChart } from './reports-charts';

describe('reports-charts', () => {
  describe('DeltaBadge', () => {
    it('renderiza variação positiva, negativa, invertida e sem base', () => {
      const { rerender } = render(<DeltaBadge percent={12.5} />);
      expect(screen.getByText('+12,5%').parentElement).toHaveClass('text-emerald-800');

      rerender(<DeltaBadge percent={12.5} invertSentiment />);
      expect(screen.getByText('+12,5%').parentElement).toHaveClass('text-rose-800');

      rerender(<DeltaBadge percent={-8.2} invertSentiment />);
      expect(screen.getByText('-8,2%').parentElement).toHaveClass('text-emerald-800');

      rerender(<DeltaBadge percent={null} label="vs anterior" />);
      expect(screen.getByText('vs anterior: Sem base')).toBeInTheDocument();
    });
  });

  describe('MonthlyEvolutionChart', () => {
    it('renderiza estado vazio quando todos os meses estão zerados', () => {
      render(
        <MonthlyEvolutionChart
          months={[
            {
              month: 1,
              label: 'Jan',
              incomeCents: 0,
              expenseCents: 0,
              resultCents: 0,
              savingsRatePercent: null,
            },
          ]}
        />,
      );
      expect(screen.getByText('Sem movimentação no período')).toBeInTheDocument();
    });

    it('renderiza gráfico acessível com rótulos e legenda quando há dados', () => {
      render(
        <MonthlyEvolutionChart
          months={[
            {
              month: 1,
              label: 'Jan',
              incomeCents: 500_000,
              expenseCents: 200_000,
              resultCents: 300_000,
              savingsRatePercent: 60,
            },
            {
              month: 2,
              label: 'Fev',
              incomeCents: 400_000,
              expenseCents: 300_000,
              resultCents: 100_000,
              savingsRatePercent: 25,
            },
          ]}
        />,
      );
      expect(screen.getByRole('img')).toBeInTheDocument();
      expect(screen.getByText('Jan')).toBeInTheDocument();
      expect(screen.getByText('Fev')).toBeInTheDocument();
      expect(screen.getByText('Receitas')).toBeInTheDocument();
      expect(screen.getByText('Despesas')).toBeInTheDocument();
    });
  });

  describe('CategoryBreakdownList', () => {
    it('renderiza estado vazio quando não há categorias', () => {
      render(<CategoryBreakdownList items={[]} />);
      expect(screen.getByText('Sem lançamentos no período')).toBeInTheDocument();
    });

    it('renderiza nome, valor formatado, quantidade e percentual', () => {
      render(
        <CategoryBreakdownList
          items={[
            {
              categoryId: 'cat-1',
              categoryName: 'Alimentação',
              color: '#e11d48',
              icon: null,
              totalCents: 120_000,
              transactionCount: 4,
              sharePercent: 60,
            },
          ]}
        />,
      );
      expect(screen.getByText('Alimentação')).toBeInTheDocument();
      expect(screen.getByText('(4)')).toBeInTheDocument();
      expect(screen.getByText(/1\.200,00/)).toBeInTheDocument();
      expect(screen.getByText('60,0%')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    });
  });
});
