// The invented record a visitor can try. Nobody in it exists, and every name says so. It holds one of
// each thing a reader should see the page do: a table, a list inside a cell, a footnote, a sender's own
// flag, an empty section, an entry the codes call "not", a paused medicine, and a section with codes and
// no text.
const T = '2.16.840.1.113883.10.20.22';
const code = (system: string, value: string, name: string, tag = 'code'): string => `<${tag} code="${value}" codeSystem="${system}" displayName="${name}"/>`;
const LOINC = '2.16.840.1.113883.6.1';
const SNOMED = '2.16.840.1.113883.6.96';
const RX = '2.16.840.1.113883.6.88';
const section = (number: string, name: string, title: string, inside: string, extra = ''): string => `
    <component><section${extra}>
      <templateId root="${T}.2.${number}"/>${code(LOINC, name, title)}
      <title>${title}</title>${inside}
    </section></component>`;
const problem = (id: string, value: string, name: string, state: string): string => `
      <entry><act classCode="ACT" moodCode="EVN"><templateId root="${T}.4.3"/><code code="CONC" codeSystem="2.16.840.1.113883.5.6"/><statusCode code="active"/>
        <entryRelationship typeCode="SUBJ"><observation classCode="OBS" moodCode="EVN"><templateId root="${T}.4.4"/>${code(SNOMED, '64572001', 'Condition')}
          <text><reference value="#${id}"/></text><statusCode code="completed"/><value xsi:type="CD" code="${value}" codeSystem="${SNOMED}" displayName="${name}"/>
          <entryRelationship typeCode="REFR"><observation classCode="OBS" moodCode="EVN"><templateId root="${T}.4.6"/>${code(LOINC, '33999-4', 'Status')}<statusCode code="completed"/><value xsi:type="CD" code="1" codeSystem="${SNOMED}" displayName="${state}"/></observation></entryRelationship>
        </observation></entryRelationship></act></entry>`;
const medicine = (id: string, value: string, name: string, state: string): string => `
      <entry><substanceAdministration classCode="SBADM" moodCode="EVN"><templateId root="${T}.4.16"/><text><reference value="#${id}"/></text><statusCode code="${state}"/>
        <consumable><manufacturedProduct classCode="MANU"><manufacturedMaterial>${code(RX, value, name)}</manufacturedMaterial></manufacturedProduct></consumable></substanceAdministration></entry>`;
const allergy = (id: string, not: boolean, substance: string): string => `
      <entry><observation classCode="OBS" moodCode="EVN"${not ? ' negationInd="true"' : ''}><templateId root="${T}.4.7"/><code code="ASSERTION" codeSystem="2.16.840.1.113883.5.4"/>
        <text><reference value="#${id}"/></text><statusCode code="completed"/><value xsi:type="CD" code="416098002" codeSystem="${SNOMED}" displayName="Allergy to drug"/>
        <participant typeCode="CSM"><participantRole classCode="MANU"><playingEntity classCode="MMAT">${code(RX, '0', substance)}</playingEntity></participantRole></participant></observation></entry>`;
const person = (given: string, family: string, after = ''): string => `<name><given>${given}</given><family>${family}</family>${after ? `<suffix>${after}</suffix>` : ''}</name>`;

export const SAMPLE_NAME = 'invented-sample.xml';

export const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<ClinicalDocument xmlns="urn:hl7-org:v3" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <realmCode code="US"/><typeId root="2.16.840.1.113883.1.3" extension="POCD_HD000040"/>
  <templateId root="${T}.1.4" extension="2015-08-01"/><id root="1.2.3.4.5" extension="SAMPLE-1"/>
  ${code(LOINC, '11488-4', 'Consultation note')}
  <title>Cardiology consultation (invented sample)</title>
  <effectiveTime value="202609141530-0400"/><confidentialityCode code="N"/><languageCode code="en-US"/>
  <recordTarget><patientRole><id root="1.2.3.4.5.6" extension="SAMPLE-0001"/>
    <addr use="HP"><streetAddressLine>1 Invented Street</streetAddressLine><city>Nowhere</city><state>ZZ</state><postalCode>00000</postalCode></addr>
    <telecom use="HP" value="tel:(555)555-0100"/>
    <patient>${person('María', 'Ejemplo-Sample')}<administrativeGenderCode code="F"/><birthTime value="19580302"/><languageCommunication><languageCode code="es"/></languageCommunication></patient>
  </patientRole></recordTarget>
  <author><time value="202609141530-0400"/><assignedAuthor><id nullFlavor="NI"/><assignedPerson>${person('Pat', 'Invented', 'MD')}</assignedPerson>
    <representedOrganization><name>Invented Heart Clinic</name></representedOrganization></assignedAuthor></author>
  <custodian><assignedCustodian><representedCustodianOrganization><id nullFlavor="NI"/><name>Invented Heart Clinic</name><telecom use="WP" value="tel:(555)555-0111"/></representedCustodianOrganization></assignedCustodian></custodian>
  <legalAuthenticator><time value="202609141605-0400"/><signatureCode code="S"/><assignedEntity><id nullFlavor="NI"/><assignedPerson>${person('Pat', 'Invented', 'MD')}</assignedPerson></assignedEntity></legalAuthenticator>
  <documentationOf><serviceEvent classCode="PCPR"><effectiveTime><low value="20260914"/><high value="20260914"/></effectiveTime></serviceEvent></documentationOf>
  <component><structuredBody>${section('2.12', '29299-5', 'Reason for visit', `
      <text><paragraph>Short of breath on stairs since June.<br/>Referred by the family clinic.</paragraph></text>`)}${section('10', '51847-2', 'Assessment and plan', `
      <text>
        <list listType="ordered">
          <item><caption>Shortness of breath</caption> The echocardiogram shows a mildly reduced pump function<footnote>Invented finding. No real person was examined.</footnote>.</item>
          <item><caption>Blood pressure</caption> Home readings are in the table under Results.<list><item>Morning readings only</item><item>Cuff checked in the office</item></list></item>
          <item>Return visit in 6 weeks.</item>
        </list>
      </text>`)}${section('6.1', '48765-2', 'Allergies', `
      <text><table><thead><tr><th>Substance</th><th>Reaction</th></tr></thead><tbody>
        <tr ID="a1"><td>Lisinopril</td><td>Cough</td></tr>
        <tr ID="a2"><td>Penicillin</td><td>Family reports none</td></tr></tbody></table></text>${allergy('a1', false, 'Lisinopril')}${allergy('a2', true, 'Penicillin')}`)}${section('1.1', '10160-0', 'Medicines', `
      <text><table><thead><tr><th>Medicine</th><th>How it is taken</th><th>Since</th></tr></thead><tbody>
        <tr ID="m1"><td>Carvedilol 6.25 mg tablet</td><td>1 tablet by mouth, twice a day</td><td>14 September 2026</td></tr>
        <tr ID="m2"><td>Furosemide 20 mg tablet</td><td>1 tablet by mouth, each morning</td><td>2 July 2026</td></tr></tbody></table></text>${medicine('m1', '200031', 'carvedilol 6.25 MG Oral Tablet', 'active')}${medicine('m2', '310429', 'furosemide 20 MG Oral Tablet', 'suspended')}`)}${section('5.1', '11450-4', 'Problems', `
      <text><list><item ID="p1">High blood pressure, since 2015</item><item ID="p2">Pneumonia, January 2026</item></list></text>${problem('p1', '38341003', 'Hypertensive disorder', 'Active')}${problem('p2', '233604007', 'Pneumonia', 'Resolved')}`)}${section('3.1', '30954-2', 'Results', `
      <text><table><caption>Blood, drawn 14 September 2026</caption><thead><tr><th>Test</th><th>Result</th><th>Sender’s range</th></tr></thead><tbody>
        <tr><td>Potassium</td><td>4.1 mmol/L</td><td>3.5 to 5.1</td></tr>
        <tr><td>BNP</td><td><content styleCode="Bold">412 pg/mL (H)</content></td><td>under 100</td></tr></tbody></table>
        <table><caption>Blood pressure at home</caption><thead><tr><th rowspan="2">Week</th><th colspan="2">Morning</th></tr><tr><th>Upper</th><th>Lower</th></tr></thead><tbody>
        <tr><td>1 to 7 September</td><td>148</td><td>88</td></tr><tr><td>8 to 14 September</td><td>142</td><td>84</td></tr></tbody></table></text>`)}${section('2.1', '11369-6', 'Vaccines', `
      <text>No information</text>`, ' nullFlavor="NI"')}${section('17', '29762-2', 'Social history', `
      <text/>
      <entry><observation classCode="OBS" moodCode="EVN"><templateId root="${T}.4.78"/>${code(LOINC, '72166-2', 'Tobacco smoking status')}<statusCode code="completed"/><effectiveTime value="20260914"/><value xsi:type="CD" code="8517006" codeSystem="${SNOMED}" displayName="Former smoker"/></observation></entry>`)}
  </structuredBody></component>
</ClinicalDocument>
`;
