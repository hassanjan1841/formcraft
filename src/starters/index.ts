import type { Flow, TemplateInfo } from '@/types/flow'
import { federalDistricts } from './districts'
import { coverLetterDocx, noticePdf, waiverPdf } from './files'

export type StarterName = 'blank' | 'waiver-of-service'

export interface StarterTemplate {
  /** Matches the documentIds in the starter's products until real ids are given on creation. */
  ref: string
  name: string
  kind: TemplateInfo['kind']
  base64: string
  mapping: Record<string, string>
}

export interface Starter {
  title: string
  flow: Flow
  templates: StarterTemplate[]
}

const blank: Starter = {
  title: 'Untitled intake',
  templates: [],
  flow: {
    gate: {
      heading: 'Check if this is right for you',
      intro: 'Answer a few questions first. It takes about two minutes.',
      startLabel: 'Start',
      acknowledgment: 'I have read this and want to continue on my own.',
      redHeading: 'We cannot help with this here',
      yellowHeading: 'Before you go on',
      allowRestart: false,
      questions: []
    },
    currency: 'usd', products: [], interview: [], instructions: '', disclaimer: ''
  }
}

/** Rule 4(d) of the Federal Rules of Civil Procedure, turned into questions. */
const waiverOfService: Starter = {
  title: 'Waiver of service in a federal lawsuit',
  templates: [
    {
      ref: 'notice', name: 'Notice and request to waive service', kind: 'pdf', base64: noticePdf,
      mapping: {
        court_district: '{court_district}', plaintiff_name: '{plaintiff_name}', defendant_name: '{defendant_name}',
        case_number: '{case_number}', recipient_name: '{recipient_name}', return_days: '{defendant_abroad=Yes?60:30}',
        notice_date: '{notice_date|long}', signer_name: '{signer_name}', signer_address: '{signer_address}',
        signer_email: '{signer_email}', signer_phone: '{signer_phone}'
      }
    },
    {
      ref: 'waiver', name: 'Waiver of the service of summons', kind: 'pdf', base64: waiverPdf,
      mapping: {
        court_district: '{court_district}', plaintiff_name: '{plaintiff_name}', defendant_name: '{defendant_name}',
        case_number: '{case_number}', signer_name: '{signer_name}', notice_date: '{notice_date|long}'
      }
    },
    { ref: 'letter', name: 'Cover letter', kind: 'docx', base64: coverLetterDocx, mapping: {} }
  ],
  flow: {
    gate: {
      heading: 'Can you ask the defendant to waive service?',
      intro: 'In a federal lawsuit you can mail the defendant a request instead of paying someone to serve them. Rule 4(d) allows it only in some cases, so these questions check yours first.',
      startLabel: 'Check my case',
      bookingUrl: 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help',
      bookingLabel: 'Find a legal aid lawyer',
      acknowledgment: 'I have read this and I want to prepare the documents myself.',
      redHeading: 'A waiver request will not work here',
      yellowHeading: 'Read this before you go on',
      allowRestart: true,
      questions: [
        {
          id: 'court', type: 'choice', label: 'Where is your lawsuit filed?',
          help: 'Look at the top of your complaint or the court’s receipt.',
          options: [
            { id: 'federal', label: 'In a federal district court', outcome: 'green' },
            { id: 'state', label: 'In a state, county or small claims court', outcome: 'red', message: 'This request comes from the federal rules and has no effect in a state court. Your state has its own rules for serving papers. The clerk of your court or a legal aid office can tell you which ones apply.' },
            { id: 'unfiled', label: 'I have not filed it yet', outcome: 'red', message: 'The request must name the court where the complaint was filed and include a copy of that complaint. File your complaint first, then come back with your case number.' }
          ]
        },
        {
          id: 'defendant', type: 'choice', label: 'Who is the defendant?',
          help: 'If you are suing more than one, answer for one of them. Each defendant needs a separate request.',
          options: [
            { id: 'adult', label: 'An adult', outcome: 'green' },
            { id: 'company', label: 'A company, partnership or association', outcome: 'green' },
            { id: 'us', label: 'The United States, a federal agency, or a federal employee sued over their job', outcome: 'red', message: 'The waiver rule does not cover the United States, its agencies, or its officers and employees. They have to be served the way Rule 4(i) describes.' },
            { id: 'government', label: 'A state, city, county or foreign government', outcome: 'red', message: 'The waiver rule does not cover state, local or foreign governments. They have to be served the way Rule 4(j) describes.' },
            { id: 'protected', label: 'A child, or an adult a court has found incompetent', outcome: 'red', message: 'The waiver rule does not cover minors or incompetent persons. They have to be served the way Rule 4(g) describes, and the court may need to protect their interests. Please speak with a lawyer before you go further.' }
          ]
        },
        {
          id: 'served', type: 'choice', label: 'Has this defendant already been formally served?',
          options: [
            { id: 'no', label: 'No', outcome: 'green' },
            { id: 'yes', label: 'Yes, they were handed the summons and complaint', outcome: 'red', message: 'There is nothing left to waive. Make sure proof of service was filed with the court.' },
            { id: 'unsure', label: 'I am not sure', outcome: 'yellow', message: 'Check the court docket or ask the clerk before you mail anything. If the defendant was already served, a waiver request can confuse the date their answer is due.' }
          ]
        },
        {
          id: 'limitations', type: 'choice', label: 'Is your deadline to sue close, or already past?',
          help: 'This is the statute of limitations, the last day you were allowed to file this kind of case.',
          options: [
            { id: 'far', label: 'No, it is far away', outcome: 'green' },
            { id: 'close', label: 'Yes, or I do not know', outcome: 'yellow', message: 'In some cases state law stops the clock only when the defendant is served, not when you file. A mailed request does not count as service. If the defendant ignores it, you could lose your claim while you wait. A lawyer can tell you whether this applies to you.' }
          ]
        },
        {
          id: 'location', type: 'choice', label: 'Where is the defendant?',
          options: [
            { id: 'us', label: 'In the United States', outcome: 'green' },
            { id: 'abroad', label: 'Outside the United States', outcome: 'yellow', next: 'pass', message: 'You can still ask, but the rule works differently. The defendant must get at least 60 days to return the form and then has 90 days to answer, and the court cannot make them pay for formal service if they refuse.' }
          ]
        },
        {
          id: 'age', type: 'number', label: 'How many days ago was the complaint filed?', unit: 'days', min: 0, max: 3650,
          rules: [
            { id: 'late', operator: 'gt', value: 90, outcome: 'red', message: 'Rule 4(m) gives you 90 days after filing to serve a defendant in the United States, and that time has run out. The court can dismiss the case or give you more time. Speak with a lawyer or ask the court for an extension before you mail a request.' },
            { id: 'soon', operator: 'gte', value: 45, outcome: 'yellow', message: 'Rule 4(m) gives you 90 days after filing to serve the defendant, and the defendant gets at least 30 of those days to answer your request. If they say no, you will have little time left to have them served.' }
          ]
        }
      ]
    },
    currency: 'usd',
    products: [
      {
        id: 'packet', kind: 'documents', name: 'Waiver of service packet', price: 0,
        description: 'The notice and request, the two-page waiver form and a cover letter, filled in with your answers. Step by step filing instructions come with it.',
        documentIds: ['notice', 'waiver', 'letter']
      },
      {
        id: 'legal-aid', kind: 'service', name: 'Talk to a legal aid lawyer', price: 0,
        description: 'Find the free legal aid office that covers your area, through the Legal Services Corporation.',
        bookingUrl: 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help'
      }
    ],
    interview: [
      {
        id: 'case', title: 'Your case', description: 'Copy these from the first page of your complaint.',
        fields: [
          { id: 'f1', key: 'court_district', type: 'select', label: 'Federal court', required: true, options: federalDistricts },
          { id: 'f2', key: 'case_number', type: 'text', label: 'Case number', help: 'For example 1:26-cv-01234', required: true },
          { id: 'f3', key: 'filed_on', type: 'date', label: 'Date the complaint was filed', required: true },
          { id: 'f4', key: 'plaintiff_name', type: 'text', label: 'Plaintiff', help: 'The person or company that sued.', required: true },
          { id: 'f5', key: 'defendant_name', type: 'text', label: 'Defendant', help: 'Only the defendant this request is for.', required: true }
        ]
      },
      {
        id: 'recipient', title: 'Who gets the request',
        fields: [
          { id: 'f6', key: 'defendant_kind', type: 'select', label: 'The defendant is', required: true, options: ['An individual', 'A company, partnership or association'] },
          { id: 'f7', key: 'recipient_name', type: 'text', label: 'Addressed to', help: 'For an individual, their full name. For a company, an officer or an agent authorized to receive service.', required: true },
          { id: 'f8', key: 'defendant_address', type: 'textarea', label: 'Mailing address', required: true },
          { id: 'f9', key: 'defendant_abroad', type: 'select', label: 'Is this address outside the United States?', required: true, options: ['No', 'Yes'] },
          { id: 'f10', key: 'defendant_country', type: 'text', label: 'Country', required: true, showIf: { key: 'defendant_abroad', equals: 'Yes' } }
        ]
      },
      {
        id: 'signer', title: 'Who signs it',
        fields: [
          { id: 'f11', key: 'signer_role', type: 'select', label: 'You are', required: true, options: ['Plaintiff, representing myself', 'Attorney for the plaintiff'] },
          { id: 'f12', key: 'signer_name', type: 'text', label: 'Your full name', required: true },
          { id: 'f13', key: 'signer_address', type: 'text', label: 'Your mailing address', help: 'On one line. The defendant returns the waiver here.', required: true },
          { id: 'f14', key: 'signer_email', type: 'email', label: 'Your email', required: true },
          { id: 'f15', key: 'signer_phone', type: 'text', label: 'Your phone number', required: true },
          { id: 'f16', key: 'notice_date', type: 'date', label: 'The day you will mail it', help: 'Every deadline counts from this date, so mail it on this day.', required: true }
        ]
      }
    ],
    instructions: [
      '# Before you mail it',
      'Check every name, the case number {case_number} and the court on each page.',
      'Sign the Notice and Request. The date on it must be the day you mail it, {notice_date|long}.',
      'Print two copies of the Waiver, each with its second page about the duty to avoid unnecessary expenses. Leave the signature lines empty. The defendant signs them.',
      'Sign the cover letter. It is a separate Word file, so you can change the wording first.',
      '# Mail it',
      'Put these in one envelope: the signed Notice and Request, a copy of the complaint, both copies of the Waiver, the cover letter, and a stamped envelope addressed to you.',
      'Send it to {recipient_name} by first-class mail or another reliable way. Keep a receipt and a copy of everything.',
      'Do not file anything with the court yet.',
      '# After you mail it',
      'The defendant has {defendant_abroad=Yes?60:30} days from {notice_date|long} to return the signed waiver.',
      'When it comes back, file it with the clerk of the {court_district}. The defendant then has {defendant_abroad=Yes?90:60} days from {notice_date|long} to answer the complaint.',
      'If it does not come back in time, have the defendant formally served with a summons. For a defendant in the United States, Rule 4(m) allows 90 days from the filing date, {filed_on|long}. That ends on {filed_on|+90}.',
      'Check the local rules of your court or ask the clerk about anything extra it wants.'
    ].join('\n'),
    disclaimer: 'This tool fills in forms with the answers you give. It is not a law firm, does not give legal advice, and does not replace a lawyer. The forms follow the text appended to Rule 4 of the Federal Rules of Civil Procedure.'
  }
}

export const starters: Record<StarterName, Starter> = { blank, 'waiver-of-service': waiverOfService }
