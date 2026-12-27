import { describe, expect, it } from 'vitest';
import { pointerSize, shareable } from '../src/share';

describe('copied links', () => {
  const page = '#/repo/rad%3Az1/blob/a_%E2%80%93_b.3mf?at=abc';
  it('uses the web address of the host in the desktop app', () => {
    expect(shareable(page, 'app://ui/index.html#/home', 'http://10.0.0.5:8082')).toBe(`http://10.0.0.5:8082/${page}`);
    expect(shareable(`app://ui/index.html${page}`, 'app://ui/index.html', 'http://10.0.0.5:8082/')).toBe(`http://10.0.0.5:8082/${page}`);
  });
  it('has nothing to share without a host, and leaves web addresses alone', () => {
    expect(shareable(page, 'app://ui/index.html', undefined)).toBeNull();
    expect(shareable(page, 'http://10.0.0.5:8082/#/home', undefined)).toBe(`http://10.0.0.5:8082/${page}`);
    expect(shareable('https://example.com/x', 'app://ui/index.html', undefined)).toBe('https://example.com/x');
  });
  it('knows a large-file placeholder from an ordinary file', () => {
    expect(pointerSize('version desktop-material/cheap-lfs/v1\noid sha256:aa\nsize 83895174\nstore local\n')).toBe(83895174);
    expect(pointerSize('version https://git-lfs.github.com/spec/v1\noid sha256:aa\nsize 12\n')).toBe(12);
    expect(pointerSize('size 12\n')).toBeNull();
  });
});
