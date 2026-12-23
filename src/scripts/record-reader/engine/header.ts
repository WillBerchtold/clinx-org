// The head of the document: whose record it is, who made it, when, what kind it is and for what dates,
// and everybody else it names. HL7 asks a receiver to be able to read the whole head
// (hl7.org/cda/stds/core/overview.html, "Recipient Responsibilities"), and the C-CDA guide lists what
// good practice shows whenever a document is viewed (hl7.org/cda/us/ccda/generalguidance.html,
// "Rendering Header Information for Human Presentation"). A value the file does not give is said to be
// not given. Nothing is worked out from other values.
import { type El, all, attr, down, isEl, one, tidy, wordsIn } from './xml';
import { when, type When } from './time';
import { CLASSES, GENDERS, NAME_USES, PARTS, PRIVACY, RELATED, ROLES, USES, nullWords } from './words';

export interface Patient {
  /** The name on the first line, or null when the file gives none. */
  name: string | null;
  /** The parts of that name as the file labels them. */
  parts: { label: string; value: string }[];
  /** Every other name in the file. */
  others: string[];
  born: When | null;
  gender: string | null;
  died: string | null;
  ids: string[];
  /** The number the sender keeps the patient under, short enough to stand beside the name, or null. */
  number: string | null;
  /** Who gave each number, and the number, for telling whether two records are of one patient. */
  keys: string[];
  contact: string[];
  /** Everything about the patient that is neither of these, as label and value. */
  more: { label: string; value: string }[];
}

export interface Person {
  /** What they are in this record. */
  role: string;
  who: string;
  /** What else the file says of them: organization, dates, address, telephone, numbers. */
  lines: string[];
}

export interface Header {
  title: string | null;
  kind: string | null;
  made: When | null;
  patients: Patient[];
  /** Who keeps the original, and so who the record came from. */
  keeper: string | null;
  authors: string[];
  signers: string[];
  /** The dates the record is about, with what the file calls them. */
  covers: { label: string; value: string }[];
  privacy: string | null;
  /** Its code, when it is more than normal. */
  restricted: string | null;
  related: string[];
  status: string | null;
  people: Person[];
  facts: { label: string; value: string }[];
}

const SDTC = 'urn:hl7-org:sdtc';
const SSN = '2.16.840.1.113883.4.1';
const NPI = '2.16.840.1.113883.4.6';

/** The words of a coded value: the sender's own, or the bare code. */
export function coded(el: El | null | undefined): string | null {
  if (!el) return null;
  const own = attr(el, 'displayName') ?? '';
  if (tidy(own) !== '') return tidy(own);
  const original = tidy(wordsIn(one(el, 'originalText')));
  if (original !== '') return original;
  for (const other of all(el, 'translation')) {
    const words = tidy(attr(other, 'displayName') ?? '');
    if (words !== '') return words;
  }
  const code = attr(el, 'code');
  if (code) return `code ${tidy(code)}${attr(el, 'codeSystemName') ? ` (${tidy(attr(el, 'codeSystemName')!)})` : ''}`;
  const none = attr(el, 'nullFlavor');
  return none ? nullWords(none) : null;
}

/** A moment, or why there is none. */
export function moment(el: El | null | undefined): When | null {
  const value = attr(el, 'value');
  if (value && value.trim() !== '') return when(value);
  const none = attr(el, 'nullFlavor');
  return none ? { words: nullWords(none), day: null } : null;
}

/** A moment or a stretch of time, in words. */
export function span(el: El | null | undefined): string | null {
  if (!el) return null;
  const single = attr(el, 'value');
  if (single && single.trim() !== '') return when(single).words;
  const [low, high, center] = [moment(one(el, 'low')), moment(one(el, 'high')), moment(one(el, 'center'))];
  if (low && high) return low.words === high.words ? low.words : `${low.words} to ${high.words}`;
  if (low) return `from ${low.words}`;
  if (high) return `to ${high.words}`;
  if (center) return `about ${center.words}`;
  const none = attr(el, 'nullFlavor');
  return none ? nullWords(none) : null;
}

const NAME_PARTS: Record<string, string> = { prefix: 'Title', given: 'Given name', family: 'Family name', suffix: 'Suffix' };

/** A name on one line. The parts stand in the usual order; loose words stay where they are. */
export function nameOf(el: El | null | undefined): string | null {
  if (!el) return null;
  const parts = el.kids.filter(isEl).filter((kid) => kid.name in NAME_PARTS && tidy(wordsIn(kid)) !== '');
  if (parts.length === 0) {
    const loose = tidy(wordsIn(el));
    if (loose !== '') return loose;
    const none = attr(el, 'nullFlavor');
    return none ? nullWords(none) : null;
  }
  const order = Object.keys(NAME_PARTS);
  const words = order.flatMap((part) => parts.filter((kid) => kid.name === part).map((kid) => tidy(wordsIn(kid))));
  const loose = tidy(el.kids.filter((kid) => typeof kid === 'string').join(' '));
  return [...words, ...(loose === '' ? [] : [loose])].join(' ');
}

/** The end of a Social Security number, whoever the file says gave it, or null when the number is another kind. */
function social(el: El): string | null {
  const extension = tidy(attr(el, 'extension') ?? '');
  if (extension === '' || !(attr(el, 'root') === SSN || /^\d{3}-\d{2}-\d{4}$/.test(extension))) return null;
  return extension.replace(/\D/g, '').slice(-4) || 'in no digits';
}

function idWords(el: El): string | null {
  const [root, extension] = [attr(el, 'root') ?? '', tidy(attr(el, 'extension') ?? '')];
  const giver = tidy(attr(el, 'assigningAuthorityName') ?? '');
  const end = social(el);
  if (end !== null) return `Social Security number, ending ${end}. The rest is in the file and is not shown.`;
  if (extension === '') return null;
  if (root === NPI) return `NPI ${extension}`;
  return giver === '' ? extension : `${extension} (${giver})`;
}
const idsOf = (el: El | null | undefined): string[] => [...new Set(all(el, 'id').map(idWords).filter((id): id is string => id !== null))];

function numberOf(role: El | null): string | null {
  const ids = all(role, 'id').filter((id) => tidy(attr(id, 'extension') ?? '') !== '');
  const own = ids.filter((id) => social(id) === null);
  if (own.length) return `Record number ${idWords(own[0]!)}${own.length > 1 ? ` and ${own.length - 1} more` : ''}`;
  return ids.length ? `Social Security number ending ${social(ids[0]!)}` : null;
}

const uses = (el: El): string => {
  const words = (attr(el, 'use') ?? '').split(/\s+/).filter(Boolean).map((use) => USES[use] ?? use);
  return words.length ? ` (${words.join(', ')})` : '';
};

const STREET = new Set(['streetAddressLine', 'streetName', 'houseNumber', 'houseNumberNumeric', 'direction', 'streetNameBase', 'streetNameType', 'additionalLocator', 'unitID', 'unitType', 'postBox', 'careOf', 'deliveryAddressLine', 'buildingNumberSuffix', 'precinct', 'censusTract']);

function addressOf(el: El): string | null {
  const parts = el.kids.filter(isEl);
  const get = (name: string): string => tidy(parts.filter((kid) => kid.name === name).map((kid) => wordsIn(kid)).join(' '));
  const street = parts.filter((kid) => STREET.has(kid.name)).map((kid) => tidy(wordsIn(kid))).filter(Boolean);
  const place = [get('city'), get('county'), [get('state'), get('postalCode')].filter(Boolean).join(' '), get('country')].filter(Boolean);
  const words = [...street, ...place].join(', ') || tidy(wordsIn(el));
  return words === '' ? null : `${words}${uses(el)}`;
}

function telecomOf(el: El): string | null {
  const value = tidy(attr(el, 'value') ?? '');
  if (value === '') return null;
  const [, scheme, rest] = /^(tel|fax|mailto|http|https):(.*)$/i.exec(value) ?? [];
  const kind = scheme?.toLowerCase();
  const words = kind === 'http' || kind === 'https' || !rest ? value : kind === 'fax' ? `fax ${rest}` : rest;
  return `${words}${uses(el)}`;
}

function contactOf(...els: (El | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const el of els) for (const address of all(el, 'addr')) out.push(addressOf(address) ?? '');
  for (const el of els) for (const telecom of all(el, 'telecom')) out.push(telecomOf(telecom) ?? '');
  return [...new Set(out.filter((line) => line !== ''))];
}

function patientOf(target: El): Patient {
  const role = one(target, 'patientRole');
  const patient = one(role, 'patient');
  const names = all(patient, 'name');
  const more: Patient['more'] = [];
  const say = (label: string, value: string | null): void => {
    if (value !== null && value !== '') more.push({ label, value });
  };
  const several = (name: string, ns?: string): string | null => {
    const found = patient ? patient.kids.filter(isEl).filter((kid) => kid.name === name && (ns === undefined ? kid.ns === patient.ns : kid.ns === ns)) : [];
    return found.map(coded).filter(Boolean).join(', ') || null;
  };
  say('Marital status', several('maritalStatusCode'));
  say('Race', [several('raceCode'), several('raceCode', SDTC)].filter(Boolean).join(', '));
  say('Ethnic group', [several('ethnicGroupCode'), several('ethnicGroupCode', SDTC)].filter(Boolean).join(', '));
  say('Religion', several('religiousAffiliationCode'));
  say(
    'Language',
    all(patient, 'languageCommunication')
      .map((spoken) => {
        const language = attr(one(spoken, 'languageCode'), 'code') ?? coded(one(spoken, 'languageCode'));
        const preferred = attr(one(spoken, 'preferenceInd'), 'value') === 'true';
        return language ? `${tongue(language)}${preferred ? ', preferred' : ''}` : null;
      })
      .filter(Boolean)
      .join('; ') || null,
  );
  const place = down(patient, 'birthplace', 'place');
  say('Born in', all(place, 'addr').map(addressOf).filter(Boolean).join(', ') || nameOf(one(place, 'name')));

  const dead = patient?.kids.filter(isEl).find((kid) => kid.ns === SDTC && kid.name === 'deceasedInd');
  const deadAt = patient?.kids.filter(isEl).find((kid) => kid.ns === SDTC && kid.name === 'deceasedTime');
  const died = deadAt && attr(deadAt, 'value') ? `Died ${moment(deadAt)!.words}` : attr(dead, 'value') === 'true' ? 'The record says the patient has died.' : null;

  const gender = one(patient, 'administrativeGenderCode');
  const genderCode = attr(gender, 'code') ?? '';
  return {
    name: nameOf(names[0]),
    parts: (names[0]?.kids.filter(isEl) ?? []).filter((kid) => kid.name in NAME_PARTS && tidy(wordsIn(kid)) !== '').map((kid) => ({ label: NAME_PARTS[kid.name]!, value: tidy(wordsIn(kid)) })),
    others: names
      .slice(1)
      .map((name) => {
        const words = nameOf(name);
        const use = (attr(name, 'use') ?? '').split(/\s+/).filter(Boolean).map((code) => NAME_USES[code] ?? code);
        return words ? `${words}${use.length ? ` (${use.join(', ')})` : ''}` : null;
      })
      .filter((name): name is string => name !== null),
    born: moment(one(patient, 'birthTime')),
    gender: tidy(attr(gender, 'displayName') ?? '') || GENDERS[genderCode] || coded(gender),
    died,
    ids: idsOf(role),
    number: numberOf(role),
    keys: all(role, 'id').filter((id) => attr(id, 'extension')).map((id) => `${attr(id, 'root') ?? ''}|${social(id) ?? tidy(attr(id, 'extension')!)}`),
    contact: contactOf(role),
    more,
  };
}

/** The person, device and organization inside one role, whatever the file calls them. */
function whoIs(role: El | null): { person: string | null; organization: string | null; lines: string[] } {
  if (!role) return { person: null, organization: null, lines: [] };
  const inside = role.kids.filter(isEl);
  const people = inside.filter((kid) => /Person$/.test(kid.name) || kid.name === 'patient' || kid.name === 'guardianPerson');
  const device = inside.find((kid) => kid.name === 'assignedAuthoringDevice');
  const organizations = inside.filter((kid) => /Organization$/.test(kid.name));
  const software = device ? [...new Set(['softwareName', 'manufacturerModelName'].map((name) => tidy(wordsIn(one(device, name)) || attr(one(device, name), 'displayName') || '')).filter(Boolean))].join(', ') : '';
  const organization = [...new Set(organizations.flatMap((org) => all(org, 'name').map(nameOf)).filter((name): name is string => name !== null))].join(', ');
  const person = people.map((one_) => nameOf(one(one_, 'name'))).find((name): name is string => name !== null) ?? null;
  return {
    person: person ?? (software === '' ? null : `Software: ${software}`),
    organization: organization === '' ? null : organization,
    lines: [coded(one(role, 'code')), person && software !== '' ? `Software: ${software}` : null, ...contactOf(role, ...organizations), ...idsOf(role)].filter((line): line is string => line !== null && line !== ''),
  };
}

function personFor(label: string, role: El | null, dates: string | null, first: (string | null)[] = []): Person {
  const { person, organization, lines } = whoIs(role);
  return {
    role: label,
    who: person ?? organization ?? 'No name given',
    lines: [person ? organization : null, ...first, dates, ...lines].filter((line): line is string => line !== null && line !== ''),
  };
}

const ENTITIES = ['assignedAuthor', 'assignedEntity', 'relatedEntity', 'intendedRecipient', 'associatedEntity', 'assignedCustodian', 'healthCareFacility'];
const roleIn = (el: El): El | null => el.kids.filter(isEl).find((kid) => ENTITIES.includes(kid.name)) ?? null;

/** A language as people call it, with the sender's code beside it: "Spanish (es)". */
function tongue(code: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(code);
    return name ? `${name} (${code})` : code;
  } catch {
    // Not a code of the standard kind. What the sender wrote is shown as it is.
    return code;
  }
}

export function readHeader(root: El): Header {
  const people: Person[] = [];
  const targets = all(root, 'recordTarget');
  for (const target of targets) {
    const role = one(target, 'patientRole');
    for (const guardian of all(one(role, 'patient'), 'guardian')) people.push(personFor(ROLES['guardian']!, guardian, null));
    const provider = one(role, 'providerOrganization');
    if (provider) people.push({ role: ROLES['providerOrganization']!, who: nameOf(one(provider, 'name')) ?? 'No name given', lines: [...contactOf(provider), ...idsOf(provider)] });
  }
  for (const part of root.kids.filter(isEl)) {
    if (part.ns !== root.ns) continue;
    const dates = span(one(part, 'time'));
    if (['author', 'dataEnterer', 'informant', 'informationRecipient', 'legalAuthenticator', 'authenticator'].includes(part.name)) people.push(personFor(ROLES[part.name]!, roleIn(part), dates));
    else if (part.name === 'custodian') {
      const keeper = down(part, 'assignedCustodian', 'representedCustodianOrganization');
      people.push({ role: ROLES['custodian']!, who: nameOf(one(keeper, 'name')) ?? 'No name given', lines: [...contactOf(keeper), ...idsOf(keeper)] });
    } else if (part.name === 'participant') {
      const role = roleIn(part);
      const kind = attr(role, 'classCode') ?? '';
      const type = attr(part, 'typeCode') ?? '';
      people.push(personFor(CLASSES[kind] ?? PARTS[type] ?? 'Other person named', role, dates, [type !== 'IND' && CLASSES[kind] && PARTS[type] ? PARTS[type]! : null]));
    } else if (part.name === 'documentationOf') {
      for (const performer of all(one(part, 'serviceEvent'), 'performer')) people.push(personFor(PARTS[attr(performer, 'typeCode') ?? ''] ?? ROLES['performer']!, roleIn(performer), dates ?? span(one(performer, 'time')), [coded(one(performer, 'functionCode'))]));
    } else if (part.name === 'componentOf') {
      const visit = one(part, 'encompassingEncounter');
      const responsible = down(visit, 'responsibleParty', 'assignedEntity');
      if (responsible) people.push(personFor(ROLES['responsibleParty']!, responsible, null));
      for (const other of all(visit, 'encounterParticipant')) people.push(personFor(PARTS[attr(other, 'typeCode') ?? ''] ?? ROLES['encounterParticipant']!, roleIn(other), span(one(other, 'time'))));
      const place = down(visit, 'location', 'healthCareFacility');
      if (place) {
        const [spot, holder] = [one(place, 'location'), one(place, 'serviceProviderOrganization')];
        const names = [nameOf(one(spot, 'name')), nameOf(one(holder, 'name'))].filter((name): name is string => name !== null);
        people.push({ role: ROLES['location']!, who: names[0] ?? coded(one(place, 'code')) ?? 'No name given', lines: [...names.slice(1), ...(names.length ? [coded(one(place, 'code'))] : []), ...contactOf(spot, holder), ...idsOf(place)].filter((line): line is string => line !== null) });
      }
    }
  }

  const covers: Header['covers'] = [];
  for (const event of all(root, 'documentationOf').flatMap((part) => all(part, 'serviceEvent'))) {
    const dates = span(one(event, 'effectiveTime'));
    const what = coded(one(event, 'code'));
    if (dates || what) covers.push({ label: 'Covers care', value: [dates, what].filter(Boolean).join(': ') });
  }
  const visit = down(root, 'componentOf', 'encompassingEncounter');
  if (visit) {
    const parts = [span(one(visit, 'effectiveTime')), coded(one(visit, 'code'))].filter(Boolean).join(': ');
    if (parts !== '') covers.push({ label: 'Visit or stay', value: parts });
    const left = coded(one(visit, 'dischargeDispositionCode'));
    if (left) covers.push({ label: 'Went to after the stay', value: left });
  }

  const privacy = one(root, 'confidentialityCode');
  const level = attr(privacy, 'code') ?? '';
  const facts: Header['facts'] = [];
  const fact = (label: string, value: string | null): void => {
    if (value !== null && value !== '') facts.push({ label, value });
  };
  const written = attr(one(root, 'languageCode'), 'code');
  fact('Language of the record', written && tongue(written));
  fact('Version', attr(one(root, 'versionNumber'), 'value'));
  const id = one(root, 'id');
  fact('Number of the document', [attr(id, 'extension'), attr(id, 'root')].filter(Boolean).join(', '));
  fact('Order it answers', all(root, 'inFulfillmentOf').flatMap((part) => idsOf(one(part, 'order'))).join(', '));
  fact('Consent', all(root, 'authorization').map((part) => [coded(down(part, 'consent', 'code')), attr(down(part, 'consent', 'statusCode'), 'code')].filter(Boolean).join(', ')).filter(Boolean).join('; '));

  const named = (name: string): string[] =>
    all(root, name).map((part) => {
      const { person, organization } = whoIs(roleIn(part));
      const dates = moment(one(part, 'time'));
      return [[person, organization].filter(Boolean).join(', ') || 'No name given', name === 'author' ? null : dates?.words].filter(Boolean).join(', ');
    });
  const status = root.kids.filter(isEl).find((kid) => kid.ns === SDTC && kid.name === 'statusCode');
  return {
    title: tidy(wordsIn(one(root, 'title'))) || null,
    kind: coded(one(root, 'code')),
    made: moment(one(root, 'effectiveTime')),
    patients: targets.map(patientOf),
    keeper: nameOf(down(root, 'custodian', 'assignedCustodian', 'representedCustodianOrganization', 'name')),
    authors: [...new Set(named('author'))],
    signers: [...new Set([...named('legalAuthenticator'), ...named('authenticator')])],
    covers,
    privacy: PRIVACY[level] ?? coded(privacy),
    restricted: level === 'R' || level === 'V' ? level : null,
    related: all(root, 'relatedDocument').map((part) => {
      const parent = one(part, 'parentDocument');
      const what = RELATED[attr(part, 'typeCode') ?? ''] ?? 'It is tied to another document';
      const number = [attr(one(parent, 'id'), 'extension'), attr(one(parent, 'id'), 'root')].filter(Boolean).join(', ');
      return `${what}${number === '' ? '' : ` (${number})`}.`;
    }),
    status: status ? tidy(attr(status, 'code') ?? '') || null : null,
    people,
    facts,
  };
}
