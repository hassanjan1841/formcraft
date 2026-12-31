/** The 94 federal judicial districts. */
const byState: Record<string, string> = {
  Alabama: 'Northern,Middle,Southern', Alaska: '', Arizona: '', Arkansas: 'Eastern,Western',
  California: 'Northern,Eastern,Central,Southern', Colorado: '', Connecticut: '', Delaware: '', Columbia: '',
  Florida: 'Northern,Middle,Southern', Georgia: 'Northern,Middle,Southern', Guam: '', Hawaii: '', Idaho: '',
  Illinois: 'Northern,Central,Southern', Indiana: 'Northern,Southern', Iowa: 'Northern,Southern', Kansas: '',
  Kentucky: 'Eastern,Western', Louisiana: 'Eastern,Middle,Western', Maine: '', Maryland: '', Massachusetts: '',
  Michigan: 'Eastern,Western', Minnesota: '', Mississippi: 'Northern,Southern', Missouri: 'Eastern,Western', Montana: '',
  Nebraska: '', Nevada: '', 'New Hampshire': '', 'New Jersey': '', 'New Mexico': '',
  'New York': 'Northern,Southern,Eastern,Western', 'North Carolina': 'Eastern,Middle,Western', 'North Dakota': '',
  'the Northern Mariana Islands': '', Ohio: 'Northern,Southern', Oklahoma: 'Northern,Eastern,Western', Oregon: '',
  Pennsylvania: 'Eastern,Middle,Western', 'Puerto Rico': '', 'Rhode Island': '', 'South Carolina': '', 'South Dakota': '',
  Tennessee: 'Eastern,Middle,Western', Texas: 'Northern,Southern,Eastern,Western', Utah: '', Vermont: '',
  'the Virgin Islands': '', Virginia: 'Eastern,Western', Washington: 'Eastern,Western',
  'West Virginia': 'Northern,Southern', Wisconsin: 'Eastern,Western', Wyoming: ''
}

export const federalDistricts: string[] = Object.entries(byState).flatMap(([state, parts]) =>
  parts ? parts.split(',').map(part => `${part} District of ${state}`) : [`District of ${state}`])
