import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatStockMovementSuccessMessage,
  formatUserErrorMessage,
  getDefaultToastDuration,
} from './toast';

test('getDefaultToastDuration auto-closes success in 4s and keeps errors and loading open', () => {
  assert.equal(getDefaultToastDuration('success'), 4000);
  assert.equal(getDefaultToastDuration('error'), null);
  assert.equal(getDefaultToastDuration('loading'), null);
  assert.equal(getDefaultToastDuration('warning'), 6000);
});

test('formatUserErrorMessage hides SQL and technical details while keeping actionable business messages', () => {
  const sqlErr = formatUserErrorMessage('ERROR: relation "stock.articles" does not exist at character 15', 'FR');
  assert.equal(/relation|stock\.articles|sql/i.test(sqlErr), false);

  const dupErr = formatUserErrorMessage('duplicate key value violates unique constraint "users_email_key"', 'FR');
  assert.equal(dupErr.includes('existe déjà'), true);
  assert.equal(/constraint|users_email_key/i.test(dupErr), false);

  const connErr = formatUserErrorMessage('connect ECONNREFUSED 127.0.0.1:5432 postgres://secret', 'FR');
  assert.equal(/econnrefused|postgres/i.test(connErr), false);

  const stockErr = formatUserErrorMessage('Stock insuffisant pour cette sortie.', 'FR');
  assert.equal(stockErr.includes('Stock insuffisant'), true);

  const permErr = formatUserErrorMessage('Accès refusé', 'FR');
  assert.equal(permErr.includes('Accès refusé'), true);

  const netErr = formatUserErrorMessage('Failed to fetch', 'FR');
  assert.equal(netErr.includes('connexion'), true);
});

test('formatStockMovementSuccessMessage renders precise French and English movement confirmations', () => {
  assert.equal(
    formatStockMovementSuccessMessage({
      type: 'sortie',
      quantite: 10,
      unite: 'Mètres',
      stockRestant: 40,
      lang: 'FR',
    }),
    'Sortie de 10 Mètres enregistrée. Stock restant : 40.'
  );

  assert.equal(
    formatStockMovementSuccessMessage({
      type: 'entree',
      quantite: 25,
      unite: 'Pcs',
      stockRestant: 65,
      lang: 'FR',
    }),
    'Entrée de 25 Pcs enregistrée. Stock restant : 65.'
  );

  assert.equal(
    formatStockMovementSuccessMessage({
      type: 'sortie',
      quantite: 5,
      unite: 'Pcs',
      stockRestant: 12,
      lang: 'EN',
    }),
    'Stock withdrawal of 5 Pcs recorded. Remaining stock: 12.'
  );
});
