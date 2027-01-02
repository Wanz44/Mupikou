import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAlertDialog,
  createConfirmDialog,
  dequeueDialog,
  enqueueDialog,
  getDefaultAlertTitle,
  shouldShowAlertDialogForToast,
} from './dialog.ts';

test('createAlertDialog builds centered Succès/Erreur/Avertissement alerts with OK button', () => {
  const okAlert = createAlertDialog({
    tone: 'success',
    message: 'Déconnexion réussie',
    lang: 'FR',
  });
  assert.equal(okAlert.kind, 'alert');
  assert.equal(okAlert.title, 'Succès');
  assert.equal(okAlert.message, 'Déconnexion réussie');
  assert.equal(okAlert.okLabel, 'OK');

  const errAlert = createAlertDialog({
    tone: 'error',
    message: 'relation "erp.factures" does not exist',
    lang: 'FR',
  });
  assert.equal(errAlert.title, 'Erreur');
  assert.equal(errAlert.okLabel, 'OK');
  assert.equal(errAlert.message.includes('relation "erp.factures"'), false);

  assert.equal(getDefaultAlertTitle('success', 'EN'), 'Success');
  assert.equal(getDefaultAlertTitle('error', 'EN'), 'Error');
  assert.equal(getDefaultAlertTitle('warning', 'FR'), 'Avertissement');
});

test('createConfirmDialog defaults to Annuler / Confirmer labels', () => {
  const confirm = createConfirmDialog({
    title: 'Se déconnecter ?',
    message: 'Voulez-vous fermer votre session ?',
    tone: 'danger',
    icon: 'logout',
    onConfirm: () => {},
  });
  assert.equal(confirm.kind, 'confirm');
  assert.equal(confirm.cancelLabel, 'Annuler');
  assert.equal(confirm.confirmLabel, 'Confirmer');
  assert.equal(confirm.tone, 'danger');
  assert.equal(confirm.icon, 'logout');
});

test('enqueueDialog and dequeueDialog keep FIFO order and deduplicate by id', () => {
  const confirm = createConfirmDialog({
    id: 'logout-confirm',
    title: 'Se déconnecter ?',
    message: 'Confirmez la déconnexion.',
    onConfirm: () => {},
  });
  const success = createAlertDialog({
    id: 'logout-result',
    tone: 'success',
    message: 'Déconnexion réussie',
  });

  let queue = enqueueDialog([], confirm);
  queue = enqueueDialog(queue, success);
  assert.equal(queue.length, 2);
  assert.equal(queue[0].id, 'logout-confirm');
  assert.equal(queue[1].id, 'logout-result');

  // Replacing by same id updates in place instead of duplicating
  const updatedSuccess = createAlertDialog({
    id: 'logout-result',
    tone: 'success',
    message: 'Déconnexion réussie (session fermée).',
  });
  queue = enqueueDialog(queue, updatedSuccess);
  assert.equal(queue.length, 2);
  assert.equal(queue[1].message, 'Déconnexion réussie (session fermée).');

  // Closing confirm reveals "Déconnexion réussie" on top
  queue = dequeueDialog(queue, 'logout-confirm');
  assert.equal(queue.length, 1);
  assert.equal(queue[0].message, 'Déconnexion réussie (session fermée).');

  queue = dequeueDialog(queue, 'logout-result');
  assert.equal(queue.length, 0);
});

test('shouldShowAlertDialogForToast routes success and error to global dialog only', () => {
  assert.equal(shouldShowAlertDialogForToast('success'), true);
  assert.equal(shouldShowAlertDialogForToast('error'), true);
  assert.equal(shouldShowAlertDialogForToast('warning'), false);
  assert.equal(shouldShowAlertDialogForToast('loading'), false);
});
