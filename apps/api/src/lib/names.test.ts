import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFullName, normalizeName, prettyName } from './names.js';

test('normalizeName ignora acento, maiúscula e espaços', () => {
  assert.equal(normalizeName('  JOÃO   da  Sílva '), 'joao da silva');
  assert.equal(normalizeName('Conceição'), normalizeName('conceicao'));
});

test('prettyName arruma nome todo minúsculo ou maiúsculo', () => {
  assert.equal(prettyName('joão DA silva'.toLowerCase()), 'João da Silva');
  assert.equal(prettyName('MARIA DOS SANTOS'), 'Maria dos Santos');
  assert.equal(prettyName('  ana   souza '), 'Ana Souza');
});

test('prettyName mantém quem já escreveu com maiúsculas', () => {
  assert.equal(prettyName('Ronald McDonald'), 'Ronald McDonald');
  assert.equal(prettyName('Davi  de Sá'), 'Davi de Sá');
});

test('isFullName exige nome e sobrenome', () => {
  assert.equal(isFullName('João'), false);
  assert.equal(isFullName('João da'), false);
  assert.equal(isFullName('Jo S'), false);
  assert.equal(isFullName('João Silva'), true);
  assert.equal(isFullName('Ana de Souza'), true);
});
