export type ResumeSection = { id: string; title: string; body: string };
export type ResumeSettings = { template: string; paper: 'A4' | 'Letter'; font: string; fontSize: number; language: string; accent: string; density: 'comfortable' | 'compact' };
export type Resume = { id: string; name: string; fullName: string; role: string; email: string; phone: string; location: string; website: string; summary: string; sections: ResumeSection[]; settings: ResumeSettings; updatedAt: string };
export const DEFAULT_SECTIONS: ResumeSection[] = [
 { id:'experience', title:'Work Experience', body:'Company Name — Job Title | 2022–Present\n• Describe your responsibilities and measurable achievements.\n• Start bullet points with strong action verbs.' },
 { id:'education', title:'Education', body:'Degree, Institution | Graduation year\nRelevant coursework, honours or academic achievements.' },
 { id:'skills', title:'Skills', body:'Skill one · Skill two · Skill three · Tools and technologies' },
 { id:'projects', title:'Projects', body:'Project name — Explain the problem, your contribution and the outcome.' },
 { id:'certifications', title:'Certifications', body:'Certification name — Issuing organization | Year' }
];
export const TEMPLATES = [
 {id:'classic',name:'Classic Professional',desc:'Traditional hierarchy with a strong ATS reading order',kind:'ATS'},
 {id:'modern',name:'Modern Teal',desc:'Contemporary typography with restrained teal accents',kind:'Modern'},
 {id:'minimal',name:'Minimal',desc:'Quiet typography and generous whitespace',kind:'Minimal'},
 {id:'corporate',name:'Corporate',desc:'Structured, formal and achievement-focused',kind:'Business'},
 {id:'international',name:'International',desc:'Clear global profile and language sections',kind:'Global'},
 {id:'academic',name:'Academic',desc:'Education, research and publication friendly',kind:'Academic'},
 {id:'technical',name:'Technical',desc:'Skills and projects receive stronger emphasis',kind:'Tech'},
 {id:'executive',name:'Executive',desc:'Leadership profile and strategic impact',kind:'Leadership'},
 {id:'graduate',name:'Graduate / Student',desc:'Designed for internships and early careers',kind:'Graduate'},
 {id:'experienced',name:'Experienced Professional',desc:'Career progression and measurable outcomes',kind:'Career'},
 {id:'compact',name:'Compact ATS',desc:'Space-efficient single-column document',kind:'ATS'},
 {id:'editorial',name:'Editorial',desc:'Distinctive serif headings, still easy to scan',kind:'Editorial'}
];
export function newResume(): Resume { return { id: crypto.randomUUID(), name:'My professional resume', fullName:'Your Name', role:'Your Professional Title', email:'you@example.com', phone:'+91 00000 00000', location:'City, Country', website:'linkedin.com/in/yourprofile', summary:'Write a concise professional summary that explains your experience, strengths and the value you bring. Keep every claim accurate and specific.', sections: DEFAULT_SECTIONS.map(s=>({...s})), settings:{template:'modern',paper:'A4',font:'Arial',fontSize:10.5,language:'English',accent:'#0c5552',density:'comfortable'}, updatedAt:new Date().toISOString() }; }
