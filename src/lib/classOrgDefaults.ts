import type { ClassOrganizationData } from '../types/campus';

export const DEFAULT_CLASS_ORG_ID = 'pai_b';

export const DEFAULT_PAI_B_ORGANIZATION: ClassOrganizationData = {
  id: DEFAULT_CLASS_ORG_ID,
  title: 'ORGANIGRAM PAI-B & PJ MATKUL',
  className: 'Semester I Kelas B (PAI-B)',
  officers: [
    { id: 'off_kosma', role: 'Kosma', name: 'Dwi Surya Putra', phone: '+62838-9930-1134' },
    { id: 'off_waka', role: 'Waka', name: 'Imam', phone: '+62 851-3467-8194' },
    { id: 'off_sek1', role: 'Sekretaris 1', name: 'Shofiya Rahmi Dzakiya Rofidah', phone: '+62 858-6017-7283' },
    { id: 'off_sek2', role: 'Sekretaris 2', name: 'Sarah Khoerunnisa', phone: '+62 821-1693-3641' },
    { id: 'off_bend1', role: 'Bendahara 1', name: 'Nabillah Nurul Fatimah', phone: '+62 857-9860-3258' },
    { id: 'off_bend2', role: 'Bendahara 2', name: 'Sri Mulyani', phone: '+62 882-0017-86624' },
  ],
  pjMatkul: [
    { id: 'pj_1', courseName: 'Landasan Pendidikan', name: 'Sarah', phone: '+62 821-1693-3641' },
    { id: 'pj_2', courseName: 'Pendidikan Akhlak', name: 'Sri', phone: '+62 882-0017-86624' },
    { id: 'pj_3', courseName: 'Sejarah Perjuangan Siliwangi', name: 'Fahmi', phone: '+62 895-6135-11456' },
    { id: 'pj_4', courseName: 'Hadis', name: 'Rasyid', phone: '+62 889-7321-9947' },
    { id: 'pj_5', courseName: 'Ilmu Kalam', name: 'Dwi', phone: '+62 838-3108-6388' },
    { id: 'pj_6', courseName: 'B. Indonesia', name: 'Wafi', phone: '+62 812-2246-6947' },
    { id: 'pj_7', courseName: 'B. Inggris', name: 'Imam', phone: '+62 851-3467-8194' },
    { id: 'pj_8', courseName: 'Pancasila', name: 'Suhendra', phone: '+62 831-6040-5044' },
    { id: 'pj_9', courseName: 'Ushul Fiqih', name: 'Putra', phone: '+62838-9930-1134' },
    { id: 'pj_10', courseName: 'B. Arab', name: 'Adli', phone: '+62 895-3053-7963' },
  ],
};
