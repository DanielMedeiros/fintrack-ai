import { describe, expect, it } from 'vitest';
import {
  buildTransactionsCsv,
  escapeCsvCell,
  formatCentsToBrlDecimal,
  sanitizeCsvFormulaCell,
} from './csv.utils';

describe('csv.utils', () => {
  describe('formatCentsToBrlDecimal', () => {
    it('formata centavos positivos, pequenos, zero e negativos sem ponto flutuante', () => {
      expect(formatCentsToBrlDecimal(0)).toBe('0,00');
      expect(formatCentsToBrlDecimal(5)).toBe('0,05');
      expect(formatCentsToBrlDecimal(99)).toBe('0,99');
      expect(formatCentsToBrlDecimal(12345)).toBe('123,45');
      expect(formatCentsToBrlDecimal(-12345)).toBe('-123,45');
      expect(formatCentsToBrlDecimal(-5)).toBe('-0,05');
      expect(formatCentsToBrlDecimal(999_999_999)).toBe('9999999,99');
    });
  });

  describe('sanitizeCsvFormulaCell', () => {
    it('neutraliza prefixos perigosos de fórmula de planilha', () => {
      expect(sanitizeCsvFormulaCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
      expect(sanitizeCsvFormulaCell('+1+1')).toBe("'+1+1");
      expect(sanitizeCsvFormulaCell('-2+3')).toBe("'-2+3");
      expect(sanitizeCsvFormulaCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
      expect(sanitizeCsvFormulaCell('\t=1+1')).toBe("'\t=1+1");
      expect(sanitizeCsvFormulaCell('\r=1+1')).toBe("'\r=1+1");
      expect(sanitizeCsvFormulaCell('  =1+1')).toBe("'  =1+1");
    });

    it('mantém textos normais inalterados', () => {
      expect(sanitizeCsvFormulaCell('Supermercado Central')).toBe('Supermercado Central');
      expect(sanitizeCsvFormulaCell('')).toBe('');
    });
  });

  describe('escapeCsvCell', () => {
    it('aplica escaping RFC 4180 para vírgulas, aspas e quebras de linha', () => {
      expect(escapeCsvCell('Simples')).toBe('Simples');
      expect(escapeCsvCell('Padaria, café')).toBe('"Padaria, café"');
      expect(escapeCsvCell('Nota "especial"')).toBe('"Nota ""especial"""');
      expect(escapeCsvCell('Linha 1\nLinha 2')).toBe('"Linha 1\nLinha 2"');
    });
  });

  describe('buildTransactionsCsv', () => {
    it('inclui BOM UTF-8, cabeçalho, linhas CRLF e sanitização anti-formula', () => {
      const csv = buildTransactionsCsv([
        {
          occurredOn: '2026-12-10',
          description: '=HYPERLINK("http://evil.local")',
          type: 'EXPENSE',
          status: 'SETTLED',
          categoryName: 'Alimentação, Mercado',
          accountName: 'Conta Principal',
          amountCents: 4590,
          isTransfer: false,
        },
        {
          occurredOn: '2026-12-11',
          description: 'Transferência interna',
          type: 'INCOME',
          status: 'SETTLED',
          categoryName: 'Transferência',
          accountName: 'Poupança',
          amountCents: 10000,
          isTransfer: true,
        },
      ]);

      expect(csv.startsWith('\uFEFF')).toBe(true);
      const lines = csv.slice(1).split('\r\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        'Data,Descrição,Tipo,Situação,Categoria,Conta,Valor (Centavos),Valor (BRL)',
      );
      expect(lines[1]).toBe(
        '2026-12-10,"\'' +
          '=HYPERLINK(""http://evil.local"")",Despesa,Realizado,"Alimentação, Mercado",Conta Principal,-4590,"-45,90"',
      );
      expect(lines[2]).toBe(
        '2026-12-11,Transferência interna,Transferência (Entrada),Realizado,Transferência,Poupança,10000,"100,00"',
      );
    });
  });
});
