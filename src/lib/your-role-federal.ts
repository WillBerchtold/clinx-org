/** Federal law on prescribing controlled drugs by video or phone, beside the state's own answer. DEA's final rule of 30 November 2026, corrected 28 December 2026. The one after it opens by June 2027. */
import type { Item } from './your-role';

const RULE = 'https://www.federalregister.gov/citation/91-FR-77660';
export const VIDEO_ENDS = '2027-08-15';
export const FEDERAL_IDS = ['federal-video', 'federal-buprenorphine'];
export const federalVideo: Item = {
  id: 'federal-video', federal: true, ask: 'What does federal law add for controlled drugs?',
  short: 'Through August 15, 2027, a clinician may prescribe controlled drugs after a live video visit, without an in-person exam first. A phone call alone is not enough. State law may be stricter.',
  work: 'Where the state asks for more, follow the state.',
  parts: [
    { say: ['The rule covers Schedules II to V. The clinician needs the right DEA registration, or an exemption.'], passages: [{ words: 'a DEA registered practitioner is authorized to prescribe schedule II-V via interactive telecommunications system with audio and video equipment permitting two-way, real-time interactive communication between the patient and distant site physician or practitioner without having conducted an in-person medical evaluation of the patient', cite: '21 CFR 1307.42(b), 91 FR 77660', href: RULE }] },
    { name: 'After August 15, 2027', say: ['A clinician who has never examined the patient in person will generally need a new DEA special registration to start controlled drugs by telehealth.', 'One type covers Schedules III to V. The other covers Schedules II to V, for listed fields such as psychiatry, pediatrics, hospice and long-term care.', 'DEA expects to take applications by June 15, 2027. Clinicians who apply by August 15 may keep prescribing by video while DEA decides, for patients in the states on their application.'], passages: [{ words: 'DEA anticipates that the online application for Special Registrations will be available on or before June 15, 2027.', cite: '21 CFR 1301.11(e)(2), (e)(3) and 1307.43, 91 FR 77660', href: RULE }] },
  ],
};
export const federalBuprenorphine: Item = {
  id: 'federal-buprenorphine', federal: true, ask: 'What does federal law say about buprenorphine by video or phone?',
  short: 'For opioid use disorder, a clinician may prescribe buprenorphine after a video or phone visit, for up to six months from the first prescription. State law may be stricter.',
  work: 'Book the in-person exam well before the six months run out.',
  parts: [{ say: ['First check the prescription database of the state where the patient is, and write the date and time in the chart.', 'Going past six months takes an in-person exam, or another telehealth route that federal law allows.'], passages: [{ words: 'for a period not to exceed six calendar months beginning on the date the first prescription is issued', cite: '21 CFR 1306.51(b)', href: 'https://www.ecfr.gov/current/title-21/section-1306.51' }] }],
};
