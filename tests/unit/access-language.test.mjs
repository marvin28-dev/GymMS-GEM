import { receiptLanguage } from '../../gem-frontend/src/utils/receipt.js';
import { expect, it } from 'vitest';
import { isFullAccess, accessOptions, accessText } from '../../gem-frontend/src/utils/accessTypes.js';
import server from '../../gem-backend/src/utils/accessTypes.js';

it('reserves both names for full access on the client and server', () => {
  for (const label of ['Full Access', ' FULL  ACCESS ', 'Acc\u00e8s complet', 'acces complet', 'ACCE\u0300S COMPLET']) {
    expect(isFullAccess(label)).toBe(true);
    expect(server.isFullAccess(label)).toBe(true);
    expect(accessOptions([label, 'Pool'])).toEqual(['Full Access', 'Pool']);
    expect(accessText(label, key => key)).toBe('packages.fullAccess');
  }
  expect(isFullAccess('Pool full access')).toBe(false);
});

it('prints the receipt in the member language', () => {
  expect(receiptLanguage({ language: 'fr' }).t('memberProfile.receiptBalanceAfter')).toBe('Solde apr\u00e8s');
  expect(receiptLanguage({ language: 'en' }).t('memberProfile.receiptBalanceAfter')).toBe('Balance After');
});
