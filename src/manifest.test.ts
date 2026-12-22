import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractManifest, extractManifests } from './extract.js';
import {
  buildManifest,
  CONFIG_KEY_PATTERN,
  MANIFEST_VERSION,
  NAMESPACED_SLUG_PATTERN,
  nodeManifestProblems,
  packageIconProblem,
  parsePackageMeta,
  SEMVER_PATTERN,
  SLUG_PATTERN,
} from './manifest.js';
import type { ICredential, INode, INodeDescription, ITemplateDescription } from './types.js';

const fakeNode: INode = {
  description: {
    slug: 'revenexx:noop',
    version: '1.0.0',
    category: 'action',
    name: 'Noop',
    images: [
      { src: 'images/noop.png', alt: { en: 'Noop node' }, category: 'screenshot' },
    ],
    inputs: {},
    outputs: [{ name: 'out', kind: 'default', dataType: 'any' }],
  },
  async execute() {
    return { outputs: {} };
  },
};

const fakeCredential: ICredential = {
  description: {
    slug: 'revenexx:smtp',
    version: '1.0.0',
    name: 'SMTP',
    images: [{ src: 'images/smtp-logo.svg', alt: 'SMTP logo', category: 'logo' }],
    authKind: 'static',
    fields: [{ key: 'host', label: 'Host', type: 'string', required: true }],
  },
  async test() {
    return { ok: true };
  },
  async resolve() {
    return { credentials: {} };
  },
};

const fakeTemplate: ITemplateDescription = {
  slug: 'revenexx:slack-to-crm',
  version: '1.0.0',
  category: 'sales',
  level: 'beginner',
  name: 'Slack to CRM',
  images: [
    { src: 'images/slack-banner.png', alt: 'Slack banner', title: 'Slack → CRM', category: 'banner' },
  ],
  blobVersion: 'v0-draft',
  definition: { nodeManifestVersion: 'v0-draft', name: 'Slack to CRM', nodes: [], edges: [] },
  triggers: [
    {
      handle: '11111111-1111-4111-8111-111111111111',
      type: 'event',
      name: 'On Slack message',
      config: { subject: 'slack.chat.message.created' },
      active: true,
    },
  ],
};

// AC-1 — A package hands over its nodes, stamped with the version of the format
// AC-2 — Credentials and templates appear only when the package has them
test('buildManifest omits credentials when none are provided [@spec:package-manifest:AC-1] [@spec:package-manifest:AC-2]', () => {
  const manifest = buildManifest([fakeNode]);

  assert.equal(manifest.manifestVersion, MANIFEST_VERSION);
  assert.equal(manifest.nodes.length, 1);
  assert.equal(manifest.credentials, undefined);
  assert.equal(manifest.templates, undefined);
});

// AC-2 — Credentials and templates appear only when the package has them
test('buildManifest includes credential descriptions when provided [@spec:package-manifest:AC-2]', () => {
  const manifest = buildManifest([fakeNode], [fakeCredential]);

  assert.equal(manifest.credentials?.length, 1);
  assert.equal(manifest.credentials?.[0]?.slug, 'revenexx:smtp');
  assert.equal(manifest.credentials?.[0]?.authKind, 'static');
});

// AC-3 — A shipped template is carried whole
test('buildManifest includes templates verbatim when provided [@spec:package-manifest:AC-3]', () => {
  const manifest = buildManifest([fakeNode], [], [fakeTemplate]);

  assert.equal(manifest.templates?.length, 1);
  assert.equal(manifest.templates?.[0]?.slug, 'revenexx:slack-to-crm');
  assert.equal(manifest.templates?.[0]?.blobVersion, 'v0-draft');
  assert.deepEqual(manifest.templates?.[0]?.definition, fakeTemplate.definition);
  assert.equal(manifest.templates?.[0]?.triggers?.[0]?.type, 'event');
  assert.equal(manifest.templates?.[0]?.triggers?.[0]?.config?.subject, 'slack.chat.message.created');
});

// AC-14 — What a VPN route replaces, and a setting that picks one, are carried as declared
test('buildManifest carries a credential network declaration and a vpn-route setting as declared [@spec:package-manifest:AC-14]', () => {
  const routedCredential: ICredential = {
    ...fakeCredential,
    description: {
      ...fakeCredential.description,
      slug: 'revenexx:sap',
      fields: [
        { key: 'host', label: 'Host', type: 'string', required: true },
        { key: 'port', label: 'Port', type: 'number', required: true },
      ],
      network: { kind: 'tcp', hostField: 'host', portField: 'port', portMapField: 'dataPorts' },
    },
  };
  const routedNode: INode = {
    ...fakeNode,
    description: {
      ...fakeNode.description,
      slug: 'revenexx:http-request',
      config: [
        { key: 'route', label: 'Network', type: 'vpn-route', routeKind: 'tcp' },
        { key: 'url', label: 'URL', type: 'string' },
      ],
    },
  };
  const manifest = buildManifest([routedNode], [routedCredential, fakeCredential]);

  assert.deepEqual(manifest.credentials?.[0]?.network, { kind: 'tcp', hostField: 'host', portField: 'port', portMapField: 'dataPorts' });
  assert.equal('network' in (manifest.credentials?.[1] ?? {}), false);
  const [route, url] = manifest.nodes[0]?.config ?? [];
  assert.equal(route?.type, 'vpn-route');
  assert.equal(route?.routeKind, 'tcp');
  assert.equal(url !== undefined && 'routeKind' in url, false);
});

// AC-5 — The manifest never carries a block about the package itself
test('buildManifest never emits a package block [@spec:package-manifest:AC-5]', () => {
  assert.equal('package' in buildManifest([fakeNode]), false);
  assert.equal('package' in buildManifest([fakeNode], [fakeCredential], [fakeTemplate]), false);
});

// AC-6 — Only the registry-relevant fields are taken from a package's metadata
test('parsePackageMeta keeps the registry-relevant fields [@spec:package-manifest:AC-6]', () => {
  const meta = parsePackageMeta({
    name: '@revenexx/integrations-nodes-core',
    version: '0.2.0',
    revenexx: { displayName: 'Core' },
    private: true,
    scripts: {},
  });

  assert.deepEqual(meta, {
    name: '@revenexx/integrations-nodes-core',
    version: '0.2.0',
    displayName: 'Core',
    icon: undefined,
  });
});

// AC-7 — The display label is read from the package's own namespaced group
test('parsePackageMeta ignores a top-level displayName (label lives under revenexx) [@spec:package-manifest:AC-7]', () => {
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', displayName: 'Core' }).displayName, undefined);
});

// AC-7 — The display label is read from the package's own namespaced group
test('parsePackageMeta leaves displayName undefined when the revenexx group is absent or non-string [@spec:package-manifest:AC-7]', () => {
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0' }).displayName, undefined);
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: {} }).displayName, undefined);
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: 'nope' }).displayName, undefined);
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { displayName: 42 } }).displayName, undefined);
});

// AC-8 — A label that is blank counts as no label, and a padded one is trimmed
test('parsePackageMeta normalises blank/whitespace displayName to undefined [@spec:package-manifest:AC-8]', () => {
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { displayName: '' } }).displayName, undefined);
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { displayName: '   ' } }).displayName, undefined);
});

// AC-8 — A label that is blank counts as no label, and a padded one is trimmed
test('parsePackageMeta trims a surrounding-whitespace displayName [@spec:package-manifest:AC-8]', () => {
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { displayName: '  Core  ' } }).displayName, 'Core');
});

// AC-9 — Name and version are trimmed, and blank ones stay blank
test('parsePackageMeta trims name/version and blanks whitespace-only ones [@spec:package-manifest:AC-9]', () => {
  assert.deepEqual(
    parsePackageMeta({ name: '  @revenexx/x  ', version: ' 1.0.0 ' }),
    { name: '@revenexx/x', version: '1.0.0', displayName: undefined, icon: undefined },
  );
  assert.deepEqual(
    parsePackageMeta({ name: '   ', version: '   ' }),
    { name: '', version: '', displayName: undefined, icon: undefined },
  );
});

// AC-10 — Metadata that is not readable yields a safe shape, not a failure
test('parsePackageMeta coerces malformed input to a safe shape [@spec:package-manifest:AC-10]', () => {
  assert.deepEqual(parsePackageMeta(null), { name: '', version: '', displayName: undefined, icon: undefined });
  assert.deepEqual(parsePackageMeta('nope'), { name: '', version: '', displayName: undefined, icon: undefined });
});

// AC-4 — Declared images are carried through untouched
test('buildManifest carries image declarations through untouched [@spec:package-manifest:AC-4]', () => {
  const manifest = buildManifest([fakeNode], [fakeCredential], [fakeTemplate]);

  assert.deepEqual(manifest.nodes[0]?.images, fakeNode.description.images);
  assert.deepEqual(manifest.credentials?.[0]?.images, fakeCredential.description.images);
  assert.deepEqual(manifest.templates?.[0]?.images, fakeTemplate.images);
});

const nodeWith = (slug: string, paletteOrder?: number): INode => ({
  description: {
    ...fakeNode.description,
    slug,
    ...(paletteOrder === undefined ? {} : { paletteOrder }),
  },
  execute: fakeNode.execute,
});

// AC-11 — A package's nodes arrive in the order it lists them
test('buildManifest keeps the order of NODES rather than sorting by slug [@spec:package-manifest:AC-11]', () => {
  const manifest = buildManifest([nodeWith('revenexx:send-email'), nodeWith('revenexx:cancel-email'), nodeWith('revenexx:get-email')]);

  assert.deepEqual(
    manifest.nodes.map((n) => n.slug),
    ['revenexx:send-email', 'revenexx:cancel-email', 'revenexx:get-email'],
  );
});

// AC-12 — A declared palette position is carried as written
test('buildManifest carries a declared paletteOrder and invents none [@spec:package-manifest:AC-12]', () => {
  const manifest = buildManifest([nodeWith('revenexx:b', 2), nodeWith('revenexx:a')]);

  assert.equal(manifest.nodes[0]?.paletteOrder, 2);
  assert.equal('paletteOrder' in (manifest.nodes[1] ?? {}), false);
});

// AC-1 — A declared value reaches the manifest as declared, a dotted name included
test('buildManifest writes a dotted output field name out as one name [@spec:output-fields:AC-1]', () => {
  const fields = {
    counts: { dataType: 'object', description: 'How many records fell into each group' },
    'counts.added': { dataType: 'number', description: { en: 'Records only in the new dataset', de: 'Nur im neuen Datensatz' } },
  } as const;
  const node: INode = {
    description: { ...fakeNode.description, outputs: [{ name: 'out', kind: 'default', dataType: 'object', fields }] },
    execute: fakeNode.execute,
  };

  // What the CLI writes to dist/manifest.json, read back.
  const written = JSON.parse(JSON.stringify(buildManifest([node])));
  const declared = written.nodes[0].outputs[0].fields;

  assert.deepEqual(Object.keys(declared), ['counts', 'counts.added']);
  assert.deepEqual(declared, fields);
  assert.equal('fields' in declared.counts, false);
});

// AC-13 — A package's folder icon is read from the same group, and one the registry would refuse stops the build
test('parsePackageMeta reads revenexx.icon trimmed, and a blank or non-text one as none [@spec:package-manifest:AC-13]', () => {
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { icon: ' lucide:bell ' } }).icon, 'lucide:bell');
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { icon: '  ' } }).icon, undefined);
  // PHP's trim() leaves a no-break space, so the registry would refuse what JS's trim() cleans
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { icon: 'lucide:bell\u00A0' } }).icon, 'lucide:bell\u00A0');
  for (const notText of [['lucide:bell'], true, 7, { name: 'bell' }]) {
    assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', revenexx: { icon: notText } }).icon, undefined);
  }
  assert.equal(parsePackageMeta({ name: 'x', version: '1.0.0', icon: 'lucide:bell' }).icon, undefined);
});

// AC-13 — A package's folder icon is read from the same group, and one the registry would refuse stops the build
test('packageIconProblem accepts a Lucide name and none, and names a malformed one [@spec:package-manifest:AC-13]', () => {
  assert.equal(packageIconProblem(undefined), undefined);
  assert.equal(packageIconProblem('lucide:message-square'), undefined);
  for (const bad of ['mdi:bell', 'bell', 'lucide:MessageSquare', 'lucide:bell-']) {
    const problem = packageIconProblem(bad) ?? '';
    assert.ok(problem.includes('"revenexx.icon"') && problem.includes(`got "${bad}"`), problem);
  }
});

// AC-15 — A name the registry would refuse stops the build, naming the node, the field and the rule
test('nodeManifestProblems accepts names the registry accepts, a camelCase setting key among them [@spec:package-manifest:AC-15]', () => {
  const node: INodeDescription = {
    ...fakeNode.description,
    version: '2.1.0-beta.1',
    outputs: [
      { name: 'not-found', kind: 'branch', dataType: 'any' },
      { sourceFromConfig: 'cases', fallback: { name: 'otherwise' }, kind: 'branch', dataType: 'any' },
    ],
    config: [
      { key: 'postalCode', label: 'Postal code', type: 'string' },
      { key: 'cases', label: 'Cases', type: 'array', dependsOn: ['postalCode'], showIf: { key: 'postalCode', op: 'exists' } },
      { key: 'account', label: 'Account', type: 'credentials-ref', credentialType: ['revenexx:smtp', 'revenexx:api-key'] },
    ],
  };
  assert.deepEqual(nodeManifestProblems([node]), []);
});

// AC-15 — A name the registry would refuse stops the build, naming the node, the field and the rule
test('nodeManifestProblems names a camelCase port name with the node, the path and the pattern [@spec:package-manifest:AC-15]', () => {
  const node: INodeDescription = {
    ...fakeNode.description,
    slug: 'openplz:lookup',
    outputs: [
      { name: 'found', kind: 'branch', dataType: 'any' },
      { name: 'notFound', kind: 'branch', dataType: 'any' },
    ],
  };
  const [problem, ...rest] = nodeManifestProblems([node]);
  assert.deepEqual(rest, []);
  assert.ok(problem?.includes('node 1 (openplz:lookup)'), problem);
  assert.ok(problem?.includes('outputs[1].name "notFound"'), problem);
  assert.ok(problem?.includes(SLUG_PATTERN), problem);
});

// AC-15 — A name the registry would refuse stops the build, naming the node, the field and the rule
test('nodeManifestProblems judges every pattern in every place the schema does, nested settings included [@spec:package-manifest:AC-15]', () => {
  const node = {
    ...fakeNode.description,
    slug: 'NoNamespace',
    version: 'v1',
    outputs: [
      { name: 'Out', kind: 'default', dataType: 'any' },
      { sourceFromConfig: 'my_cases', fallback: { name: 'Else' }, kind: 'branch', dataType: 'any' },
    ],
    config: [
      {
        key: '1st',
        label: 'x',
        type: 'object',
        dependsOn: ['ok', 'bad key'],
        showIf: { key: '-x', op: 'exists' },
        credentialType: 'smtp',
        properties: [{ key: 'inner_key', label: 'x', type: 'string' }],
      },
      {
        key: 'rows',
        label: 'x',
        type: 'array',
        credentialType: ['revenexx:ok', 'Bad:Type'],
        items: { key: 'row', label: 'x', type: 'object', properties: [{ key: '_deep', label: 'x', type: 'string' }] },
      },
    ],
  } as INodeDescription;
  const problems = nodeManifestProblems([node]);
  const expected: Array<[string, string]> = [
    ['slug "NoNamespace"', NAMESPACED_SLUG_PATTERN],
    ['version "v1"', SEMVER_PATTERN],
    ['outputs[0].name "Out"', SLUG_PATTERN],
    ['outputs[1].sourceFromConfig "my_cases"', SLUG_PATTERN],
    ['outputs[1].fallback.name "Else"', SLUG_PATTERN],
    ['config[0].key "1st"', CONFIG_KEY_PATTERN],
    ['config[0].dependsOn[1] "bad key"', CONFIG_KEY_PATTERN],
    ['config[0].showIf.key "-x"', CONFIG_KEY_PATTERN],
    ['config[0].credentialType "smtp"', NAMESPACED_SLUG_PATTERN],
    ['config[0].properties[0].key "inner_key"', CONFIG_KEY_PATTERN],
    ['config[1].credentialType[1] "Bad:Type"', NAMESPACED_SLUG_PATTERN],
    ['config[1].items.properties[0].key "_deep"', CONFIG_KEY_PATTERN],
  ];
  assert.equal(problems.length, expected.length, problems.join('\n'));
  for (const [i, [where, pattern]] of expected.entries()) {
    assert.ok(problems[i]?.includes(where) && problems[i]?.includes(pattern), `${where}: ${problems[i]}`);
  }
});

// AC-15 — A name the registry would refuse stops the build, naming the node, the field and the rule
test('the name patterns are the registry schema\'s text, character for character [@spec:package-manifest:AC-15]', () => {
  // Copied from V0DraftSchema.php, and nothing on that side compares them; written
  // out here so a change to a constant is a visible change to this test too.
  assert.equal(SLUG_PATTERN, '^[a-z][a-z0-9-]{0,62}$');
  assert.equal(NAMESPACED_SLUG_PATTERN, '^[a-z][a-z0-9-]{0,62}:[a-z][a-z0-9-]{0,62}$');
  assert.equal(SEMVER_PATTERN, String.raw`^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$`);
  assert.equal(CONFIG_KEY_PATTERN, '^[a-zA-Z][a-zA-Z0-9-]*$');
});

// AC-16 — Every node says whether it is a loop, as its code does
test('buildManifest writes iteration on every node, true only for one with extractItems [@spec:package-manifest:AC-16]', () => {
  const loop = {
    description: { ...fakeNode.description, slug: 'test:loop' },
    async execute() {
      return { outputs: {} };
    },
    extractItems: () => [],
  };
  // A node that declares the loop's output names but does not iterate is not a loop,
  // and a description cannot claim the key for itself.
  const lookalike = {
    description: {
      ...fakeNode.description,
      slug: 'test:lookalike',
      outputs: [
        { name: 'item', kind: 'default' as const, dataType: 'any' as const },
        { name: 'done', kind: 'default' as const, dataType: 'any' as const },
      ],
      iteration: true,
    },
    async execute() {
      return { outputs: {} };
    },
  };
  const manifest = buildManifest([fakeNode, loop, lookalike]);

  assert.deepEqual(
    manifest.nodes.map((n) => [n.slug, n.iteration]),
    [
      [fakeNode.description.slug, false],
      ['test:loop', true],
      ['test:lookalike', false],
    ],
  );
  assert.ok(manifest.nodes.every((n) => Object.hasOwn(n, 'iteration')));
  // The helpers a package may build its manifest with say the same, so no path
  // leaves the key out.
  assert.deepEqual(
    extractManifests([fakeNode, loop, lookalike]).map((n) => n.iteration),
    [false, true, false],
  );
  assert.equal(extractManifest(lookalike).iteration, false);
});

// AC-17 — A setting that asks for a date or a datetime is carried as declared
test('buildManifest carries a date and a datetime setting with the type they were declared with [@spec:package-manifest:AC-17]', () => {
  const dated: INode = {
    ...fakeNode,
    description: {
      ...fakeNode.description,
      slug: 'test:dated',
      config: [
        { key: 'paymentDate', label: 'Payment date', type: 'date', expressionAllowed: true },
        { key: 'modifiedSince', label: 'Changed since', type: 'datetime' },
      ],
    },
  };
  const manifest = buildManifest([dated]);

  assert.deepEqual(
    manifest.nodes[0]?.config?.map((field) => [field.key, field.type]),
    [
      ['paymentDate', 'date'],
      ['modifiedSince', 'datetime'],
    ],
  );
  assert.equal(manifest.nodes[0]?.config?.[0]?.expressionAllowed, true);
});

// AC-18 — A node's search words are carried as declared
test('buildManifest carries declared keywords in every language and invents none [@spec:package-manifest:AC-18]', () => {
  const keywords = [{ en: 'loop', de: 'Schleife' }, { en: 'for each', de: 'für jeden' }, 'repeat'];
  const searchable: INode = {
    ...fakeNode,
    description: { ...fakeNode.description, slug: 'test:searchable', keywords },
  };
  const manifest = buildManifest([searchable, nodeWith('test:plain')]);

  assert.deepEqual(manifest.nodes[0]?.keywords, keywords);
  assert.equal('keywords' in (manifest.nodes[1] ?? {}), false);
});

// AC-19 — A node's tagline is carried as declared
test('buildManifest carries a declared tagline in every language and invents none [@spec:package-manifest:AC-19]', () => {
  const tagline = { en: 'Lists the requests in a desk queue', de: 'Listet die Anfragen einer Queue' };
  const tagged: INode = {
    ...fakeNode,
    description: { ...fakeNode.description, slug: 'test:tagged', tagline },
  };
  const manifest = buildManifest([tagged, nodeWith('test:plain')]);

  assert.deepEqual(manifest.nodes[0]?.tagline, tagline);
  assert.equal('tagline' in (manifest.nodes[1] ?? {}), false);
});
