/// <reference types="vite/client" />
import compose from '../../docker-compose.yml?raw';
import dockerfile from '../../Dockerfile?raw';
import nvmrc from '../../.nvmrc?raw';
import pkg from '../../package.json';

// The Docker files name a Node version and npm scripts that live elsewhere, and
// nothing else notices when those change
describe.each([['docker-compose.yml', compose], ['Dockerfile', dockerfile]])('%s', (_, file) => {
  it('runs the Node version the project does', () => {
    const [, major] = /(\d+)/.exec(nvmrc) ?? [];
    const images = [...file.matchAll(/\bnode:(\d+)/g)].map((match) => match[1]);
    expect(images.length).toBeGreaterThan(0);
    expect(new Set(images)).toEqual(new Set([major]));
  });

  it('runs npm scripts that exist', () => {
    const used = [...file.matchAll(/\b(?:npm|yarn) (?:run )?([\w:]+)/g)]
      .map((match) => match[1])
      .filter((command) => command !== 'ci');
    expect(used.length).toBeGreaterThan(0);
    for (const script of used) expect(pkg.scripts).toHaveProperty([script]);
  });
});
