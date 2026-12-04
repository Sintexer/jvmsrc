import { describe, expect, test } from 'bun:test';
import { buildSourceOutline } from './source-outline.js';

const javaSource = [
  'package a;',
  '',
  'public class Foo {',
  '  /** Adds. */',
  '  @Deprecated',
  '  public int add(int a, int b) {',
  '    return a + b;',
  '  }',
  '',
  '  Foo() {',
  '  }',
  '}',
  '',
].join('\n');

describe('buildSourceOutline', () => {
  test('shouldListMethodSignaturesWithLineRangesWhenJavaSource', () => {
    const out = buildSourceOutline(javaSource, 'a.Foo', 'java');
    expect(out).not.toBeNull();
    expect(out).toContain('public int add(int a, int b)');
    expect(out).toContain('Foo()');
    expect(out).toMatch(/L\d+-\d+\s+public int add/);
    expect(out).not.toContain('return a + b');
  });

  test('shouldStateSizeAndHowToGetBodiesInHeader', () => {
    const out = buildSourceOutline(javaSource, 'a.Foo', 'java')!;
    expect(out).toContain(`${javaSource.length} chars`);
    expect(out).toContain('methodNames');
    expect(out).toContain('startLine');
    expect(out).toContain('wholeFile');
  });

  test('shouldReturnHeaderOnlyWhenLanguageHasNoMethodSpans', () => {
    const out = buildSourceOutline('object X { def f = 1 }\n', 'a.X', 'scala')!;
    expect(out).toContain('startLine');
    expect(out).not.toContain('def f');
  });

  test('shouldReturnHeaderOnlyWhenTypeIsNotInSource', () => {
    const out = buildSourceOutline(javaSource, 'a.Missing', 'java')!;
    expect(out).toContain('startLine');
    expect(out).not.toMatch(/L\d+-\d+/);
  });
});
