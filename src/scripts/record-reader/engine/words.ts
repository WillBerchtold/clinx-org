// The short codes a record carries, in words. The words follow HL7's own definitions
// (terminology.hl7.org: NullFlavor, ActStatus, Confidentiality, ParticipationType, and the C-CDA guide).
// A code that is not on a list here is shown as the sender wrote it.

/** Why a value is missing. */
export const NULLS: Record<string, string> = {
  NI: 'no information',
  UNK: 'unknown',
  ASKU: 'asked, and not known',
  NASK: 'not asked',
  NAV: 'not available for now',
  NAVU: 'not available',
  MSK: 'held back by the sender',
  NA: 'not applicable',
  OTH: 'other, not in the list of codes',
  NP: 'not present',
  INV: 'not valid',
  UNC: 'not coded',
  TRC: 'a trace',
};
/** Whether these words only say that a value is missing. */
export const isNothing = (words: string): boolean => /^(no value \([A-Z]+\)|.+ \((NI|UNK|ASKU|NASK|NAV|NAVU|MSK|NA|OTH|NP|INV|UNC)\))$/.test(words) && (words.startsWith('no value') || Object.keys(NULLS).some((code) => words === `${NULLS[code]!} (${code})`));
export const nullWords = (code: string): string => (Object.hasOwn(NULLS, code) ? `${NULLS[code]!} (${code})` : `no value (${code})`);

/** What a section's own mark means, in a sentence. */
export const SECTION_NULLS: Record<string, string> = {
  NI: 'The sender marked this section "no information". The sender’s system had nothing to send here. That does not mean the patient has none.',
  MSK: 'The sender marked this section as held back. There is information here, and the sender left it out for security, privacy or another reason.',
  UNK: 'The sender marked this section "unknown".',
  NASK: 'The sender marked this section "not asked".',
  ASKU: 'The sender marked this section "asked, and not known".',
  NA: 'The sender marked this section "not applicable".',
  NAV: 'The sender marked this section "not available for now".',
};
export const sectionNull = (code: string): string => (Object.hasOwn(SECTION_NULLS, code) ? SECTION_NULLS[code]! : `The sender marked this section as having no value (${code}).`);

/** The states of an entry that say it did not go the normal way. The meaning is HL7's, shortened. */
export const STATES: Record<string, string> = {
  nullified: 'entered in error',
  aborted: 'stopped before it was finished',
  cancelled: 'dropped before it began',
  suspended: 'paused',
  held: 'put on hold',
  obsolete: 'replaced by a newer entry',
};

/** The codes a sender puts on a result that is out of the ordinary, high or low (terminology.hl7.org: ObservationInterpretation). */
export const MARKED = new Set(['A', 'AA', 'H', 'HH', 'HU', 'H>', 'HX', '>', 'L', 'LL', 'LU', 'L<', 'LX', '<']);

export const PRIVACY: Record<string, string> = { N: 'Normal', R: 'Restricted', V: 'Very restricted', L: 'Low', M: 'Moderate', U: 'Unrestricted' };

export const GENDERS: Record<string, string> = { F: 'Female', M: 'Male', UN: 'Undifferentiated' };

/** The usual sections by their code (loinc.org), with words that stand in their titles. */
export const TITLES: Record<string, readonly [string, RegExp]> = {
  '48765-2': ['allergies', /allerg/i],
  '10160-0': ['medicines', /medic(ation|ine)/i],
  '11450-4': ['problems', /problem|diagnos[ei]s/i],
  '47519-4': ['procedures', /procedure|surger/i],
  '30954-2': ['results', /result|\blabs?\b|laborat|\btests?\b/i],
  '11369-6': ['vaccines', /immuni[sz]|vaccin/i],
  '8716-3': ['vital signs', /vital/i],
};

/** What a person or an organization in the header is there as. */
export const ROLES: Record<string, string> = {
  author: 'Author',
  dataEnterer: 'Typed in by',
  informant: 'Gave information',
  custodian: 'Keeps the original',
  informationRecipient: 'Meant for',
  legalAuthenticator: 'Signed, with legal responsibility',
  authenticator: 'Signed',
  performer: 'Gave the care',
  responsibleParty: 'Responsible for the visit',
  encounterParticipant: 'Took part in the visit',
  guardian: 'Guardian',
  providerOrganization: 'Patient’s provider organization',
  location: 'Place of the visit',
};

/** The type of a `participant` in the header, and of someone who took part in a visit or a service. */
export const PARTS: Record<string, string> = {
  IND: 'Other person named',
  CALLBCK: 'Call back to',
  REF: 'Referred by',
  REFB: 'Referred by',
  REFT: 'Referred to',
  HLD: 'Insurance holder',
  COV: 'Insured',
  ADM: 'Admitted by',
  ATND: 'Attending',
  CON: 'Consultant',
  DIS: 'Discharged by',
  PRF: 'Gave the care',
  PPRF: 'Main performer',
  SPRF: 'Second performer',
  ENT: 'Typed in by',
  INF: 'Gave information',
  IRCP: 'Meant for',
  TRC: 'To be told',
  PRCP: 'Meant for, first',
};
/** The class of the role a header participant plays. */
export const CLASSES: Record<string, string> = {
  NOK: 'Next of kin',
  ECON: 'Emergency contact',
  CAREGIVER: 'Caregiver',
  PRS: 'Personal relationship',
  GUARD: 'Guardian',
  GUAR: 'Guarantor',
  POLHOLD: 'Policy holder',
  PAYOR: 'Payer',
  COVPTY: 'Covered party',
  AGNT: 'Agent',
  ASSIGNED: 'Assigned person',
  PROV: 'Provider',
  QUAL: 'Qualified person',
};

export const USES: Record<string, string> = { HP: 'home', H: 'home', HV: 'vacation home', WP: 'work', DIR: 'work, direct', PUB: 'work, public', MC: 'mobile', EC: 'emergency', TMP: 'temporary', BAD: 'marked as wrong', PST: 'mail', PHYS: 'visits' };
export const NAME_USES: Record<string, string> = { L: 'legal', P: 'also called', A: 'artist or stage', I: 'indigenous or tribal', ASGN: 'assigned', C: 'license', R: 'religious', SRCH: 'for searching' };

/** The kind of a coded entry. */
export const KINDS: Record<string, string> = {
  act: 'Act',
  observation: 'Observation',
  procedure: 'Procedure',
  encounter: 'Visit',
  substanceAdministration: 'Medicine or vaccine',
  supply: 'Supply',
  organizer: 'Group',
  observationMedia: 'Attachment',
  regionOfInterest: 'Part of a picture',
};

/** An entry that is not about something that happened. */
export const MOODS: Record<string, string> = { INT: 'planned', RQO: 'ordered', PRMS: 'promised', PRP: 'proposed', ARQ: 'appointment asked for', APT: 'appointment', GOL: 'goal', EXPEC: 'expected', RSK: 'risk', OPT: 'option', DEF: 'definition', 'EVN.CRT': 'condition' };

/** How a document stands to another one. */
export const RELATED: Record<string, string> = { RPLC: 'It replaces an earlier document', APND: 'It adds to an earlier document', XFRM: 'It was made from another document' };
