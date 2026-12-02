export type District = { name: string; upazilas: string[] };
export type Division = { name: string; districts: District[] };

// Format:  Division=District:Upazila,Upazila;District:Upazila,...
const RAW = `
Barishal=Barguna:Amtali,Bamna,Barguna Sadar,Betagi,Patharghata,Taltali;Barishal:Agailjhara,Babuganj,Bakerganj,Banaripara,Gournadi,Hizla,Barishal Sadar,Mehendiganj,Muladi,Wazirpur;Bhola:Bhola Sadar,Burhanuddin,Char Fasson,Daulatkhan,Lalmohan,Manpura,Tazumuddin;Jhalokati:Jhalokati Sadar,Kathalia,Nalchity,Rajapur;Patuakhali:Bauphal,Dashmina,Dumki,Galachipa,Kalapara,Mirzaganj,Patuakhali Sadar,Rangabali;Pirojpur:Bhandaria,Kawkhali,Mathbaria,Nazirpur,Nesarabad,Pirojpur Sadar,Zianagar
Chattogram=Bandarban:Ali Kadam,Bandarban Sadar,Lama,Naikhongchhari,Rowangchhari,Ruma,Thanchi;Brahmanbaria:Akhaura,Ashuganj,Bancharampur,Bijoynagar,Brahmanbaria Sadar,Kasba,Nabinagar,Nasirnagar,Sarail;Chandpur:Chandpur Sadar,Faridganj,Haimchar,Haziganj,Kachua,Matlab Dakshin,Matlab Uttar,Shahrasti;Chattogram:Anwara,Banshkhali,Boalkhali,Chandanaish,Fatikchhari,Hathazari,Karnaphuli,Lohagara,Mirsharai,Patiya,Rangunia,Raozan,Sandwip,Satkania,Sitakunda,Kotwali,Panchlaish,Khulshi,Pahartali,Double Mooring,Halishahar,Bakalia,Chandgaon,Bandar,Bayejid Bostami,Patenga;Cumilla:Barura,Brahmanpara,Burichang,Chandina,Chauddagram,Daudkandi,Debidwar,Homna,Laksam,Lalmai,Meghna,Monohargonj,Muradnagar,Nangalkot,Cumilla Sadar,Cumilla Sadar Dakshin,Titas;Cox's Bazar:Chakaria,Cox's Bazar Sadar,Eidgaon,Kutubdia,Maheshkhali,Pekua,Ramu,Teknaf,Ukhia;Feni:Chhagalnaiya,Daganbhuiyan,Feni Sadar,Fulgazi,Parshuram,Sonagazi;Khagrachhari:Dighinala,Guimara,Khagrachhari Sadar,Lakshmichhari,Mahalchhari,Manikchhari,Matiranga,Panchhari,Ramgarh;Lakshmipur:Kamalnagar,Lakshmipur Sadar,Raipur,Ramganj,Ramgati;Noakhali:Begumganj,Chatkhil,Companiganj,Hatiya,Kabirhat,Noakhali Sadar,Senbagh,Sonaimuri,Subarnachar;Rangamati:Baghaichhari,Barkal,Belaichhari,Juraichhari,Kaptai,Kawkhali,Langadu,Naniarchar,Rajasthali,Rangamati Sadar
Dhaka=Dhaka:Dhamrai,Dohar,Keraniganj,Nawabganj,Savar,Adabor,Badda,Banani,Cantonment,Demra,Dhanmondi,Gulshan,Hazaribagh,Jatrabari,Kafrul,Kamrangirchar,Khilgaon,Khilkhet,Lalbagh,Mirpur,Mohammadpur,Motijheel,Pallabi,Rampura,Sabujbagh,Shahbagh,Tejgaon,Uttara,Wari,Bangshal,Bimanbandar,Chawkbazar,Dakshinkhan,Darus Salam,Gendaria,Kadamtali,Kalabagan,Kotwali,New Market,Paltan,Ramna,Shah Ali,Sher-e-Bangla Nagar,Shyampur,Sutrapur,Tejgaon Industrial Area,Turag,Uttarkhan;Faridpur:Alfadanga,Bhanga,Boalmari,Charbhadrasan,Faridpur Sadar,Madhukhali,Nagarkanda,Sadarpur,Saltha;Gazipur:Gazipur Sadar,Kaliakair,Kaliganj,Kapasia,Sreepur,Tongi;Gopalganj:Gopalganj Sadar,Kashiani,Kotalipara,Muksudpur,Tungipara;Kishoreganj:Austagram,Bajitpur,Bhairab,Hossainpur,Itna,Karimganj,Katiadi,Kishoreganj Sadar,Kuliarchar,Mithamain,Nikli,Pakundia,Tarail;Madaripur:Dasar,Kalkini,Madaripur Sadar,Rajoir,Shibchar;Manikganj:Daulatpur,Ghior,Harirampur,Manikganj Sadar,Saturia,Shivalaya,Singair;Munshiganj:Gazaria,Lohajang,Munshiganj Sadar,Sirajdikhan,Sreenagar,Tongibari;Narayanganj:Araihazar,Bandar,Narayanganj Sadar,Rupganj,Sonargaon;Narsingdi:Belabo,Monohardi,Narsingdi Sadar,Palash,Raipura,Shibpur;Rajbari:Baliakandi,Goalanda,Kalukhali,Pangsha,Rajbari Sadar;Shariatpur:Bhedarganj,Damudya,Gosairhat,Naria,Shariatpur Sadar,Zajira;Tangail:Basail,Bhuapur,Delduar,Dhanbari,Ghatail,Gopalpur,Kalihati,Madhupur,Mirzapur,Nagarpur,Sakhipur,Tangail Sadar
Khulna=Bagerhat:Bagerhat Sadar,Chitalmari,Fakirhat,Kachua,Mollahat,Mongla,Morrelganj,Rampal,Sarankhola;Chuadanga:Alamdanga,Chuadanga Sadar,Damurhuda,Jibannagar;Jashore:Abhaynagar,Bagherpara,Chaugachha,Jashore Sadar,Jhikargachha,Keshabpur,Manirampur,Sharsha;Jhenaidah:Harinakunda,Jhenaidah Sadar,Kaliganj,Kotchandpur,Maheshpur,Shailkupa;Khulna:Batiaghata,Dacope,Dighalia,Dumuria,Koyra,Paikgachha,Phultala,Rupsa,Terokhada,Khulna Sadar,Sonadanga,Khalishpur,Daulatpur,Khan Jahan Ali;Kushtia:Bheramara,Daulatpur,Khoksa,Kumarkhali,Kushtia Sadar,Mirpur;Magura:Magura Sadar,Mohammadpur,Shalikha,Sreepur;Meherpur:Gangni,Meherpur Sadar,Mujibnagar;Narail:Kalia,Lohagara,Narail Sadar;Satkhira:Assasuni,Debhata,Kalaroa,Kaliganj,Satkhira Sadar,Shyamnagar,Tala
Mymensingh=Jamalpur:Bakshiganj,Dewanganj,Islampur,Jamalpur Sadar,Madarganj,Melandaha,Sarishabari;Mymensingh:Bhaluka,Dhobaura,Fulbaria,Gaffargaon,Gauripur,Haluaghat,Ishwarganj,Muktagachha,Mymensingh Sadar,Nandail,Phulpur,Tarakanda,Trishal;Netrokona:Atpara,Barhatta,Durgapur,Kalmakanda,Kendua,Khaliajuri,Madan,Mohanganj,Netrokona Sadar,Purbadhala;Sherpur:Jhenaigati,Nakla,Nalitabari,Sherpur Sadar,Sreebardi
Rajshahi=Bogura:Adamdighi,Bogura Sadar,Dhunat,Dhupchanchia,Gabtali,Kahaloo,Nandigram,Sariakandi,Shajahanpur,Sherpur,Shibganj,Sonatola;Chapainawabganj:Bholahat,Gomastapur,Nachole,Nawabganj Sadar,Shibganj;Joypurhat:Akkelpur,Joypurhat Sadar,Kalai,Khetlal,Panchbibi;Naogaon:Atrai,Badalgachhi,Dhamoirhat,Manda,Mohadevpur,Naogaon Sadar,Niamatpur,Patnitala,Porsha,Raninagar,Sapahar;Natore:Bagatipara,Baraigram,Gurudaspur,Lalpur,Natore Sadar,Singra,Naldanga;Pabna:Atgharia,Bera,Bhangura,Chatmohar,Faridpur,Ishwardi,Pabna Sadar,Santhia,Sujanagar;Rajshahi:Bagha,Bagmara,Charghat,Durgapur,Godagari,Mohanpur,Paba,Puthia,Tanore,Rajshahi Sadar,Boalia,Matihar,Rajpara,Shah Makhdum;Sirajganj:Belkuchi,Chauhali,Kamarkhanda,Kazipur,Raiganj,Shahjadpur,Sirajganj Sadar,Tarash,Ullahpara
Rangpur=Dinajpur:Birampur,Birganj,Biral,Bochaganj,Chirirbandar,Phulbari,Ghoraghat,Hakimpur,Kaharole,Khansama,Dinajpur Sadar,Nawabganj,Parbatipur;Gaibandha:Fulchhari,Gaibandha Sadar,Gobindaganj,Palashbari,Sadullapur,Saghata,Sundarganj;Kurigram:Bhurungamari,Char Rajibpur,Chilmari,Phulbari,Kurigram Sadar,Nageshwari,Rajarhat,Raumari,Ulipur;Lalmonirhat:Aditmari,Hatibandha,Kaliganj,Lalmonirhat Sadar,Patgram;Nilphamari:Dimla,Domar,Jaldhaka,Kishoreganj,Nilphamari Sadar,Saidpur;Panchagarh:Atwari,Boda,Debiganj,Panchagarh Sadar,Tetulia;Rangpur:Badarganj,Gangachhara,Kaunia,Mithapukur,Pirgachha,Pirganj,Rangpur Sadar,Taraganj;Thakurgaon:Baliadangi,Haripur,Pirganj,Ranisankail,Thakurgaon Sadar
Sylhet=Habiganj:Ajmiriganj,Bahubal,Baniachong,Chunarughat,Habiganj Sadar,Lakhai,Madhabpur,Nabiganj,Shaistaganj;Moulvibazar:Barlekha,Juri,Kamalganj,Kulaura,Moulvibazar Sadar,Rajnagar,Sreemangal;Sunamganj:Bishwambarpur,Chhatak,Dakshin Sunamganj,Derai,Dharampasha,Dowarabazar,Jagannathpur,Jamalganj,Sullah,Sunamganj Sadar,Tahirpur,Madhyanagar;Sylhet:Balaganj,Beanibazar,Bishwanath,Companiganj,Dakshin Surma,Fenchuganj,Golapganj,Gowainghat,Jaintiapur,Kanaighat,Osmani Nagar,Sylhet Sadar,Zakiganj
`;

export const LOCATIONS: Division[] = RAW.trim()
  .split("\n")
  .map((line) => {
    const [name, rest] = line.split("=");
    return {
      name: name.trim(),
      districts: rest.split(";").map((d) => {
        const [dn, us] = d.split(":");
        return { name: dn.trim(), upazilas: us.split(",").map((u) => u.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b)) };
      }),
    };
  });

export function isValidLocation(division: string, district: string, upazila: string): boolean {
  const div = LOCATIONS.find((d) => d.name === division);
  const dist = div?.districts.find((d) => d.name === district);
  return Boolean(dist && dist.upazilas.includes(upazila));
}

// ───── bn-names.ts ─────
/** Bangla names for divisions and districts (upazilas are shown in English). */
export const BN_NAMES: Record<string, string> = {
  Barishal: "বরিশাল", Chattogram: "চট্টগ্রাম", Dhaka: "ঢাকা", Khulna: "খুলনা", Mymensingh: "ময়মনসিংহ",
  Rajshahi: "রাজশাহী", Rangpur: "রংপুর", Sylhet: "সিলেট",
  Barguna: "বরগুনা", Bhola: "ভোলা", Jhalokati: "ঝালকাঠি", Patuakhali: "পটুয়াখালী", Pirojpur: "পিরোজপুর",
  Bandarban: "বান্দরবান", Brahmanbaria: "ব্রাহ্মণবাড়িয়া", Chandpur: "চাঁদপুর", Cumilla: "কুমিল্লা",
  "Cox's Bazar": "কক্সবাজার", Feni: "ফেনী", Khagrachhari: "খাগড়াছড়ি", Lakshmipur: "লক্ষ্মীপুর",
  Noakhali: "নোয়াখালী", Rangamati: "রাঙ্গামাটি",
  Faridpur: "ফরিদপুর", Gazipur: "গাজীপুর", Gopalganj: "গোপালগঞ্জ", Kishoreganj: "কিশোরগঞ্জ",
  Madaripur: "মাদারীপুর", Manikganj: "মানিকগঞ্জ", Munshiganj: "মুন্সীগঞ্জ", Narayanganj: "নারায়ণগঞ্জ",
  Narsingdi: "নরসিংদী", Rajbari: "রাজবাড়ী", Shariatpur: "শরীয়তপুর", Tangail: "টাঙ্গাইল",
  Bagerhat: "বাগেরহাট", Chuadanga: "চুয়াডাঙ্গা", Jashore: "যশোর", Jhenaidah: "ঝিনাইদহ", Kushtia: "কুষ্টিয়া",
  Magura: "মাগুরা", Meherpur: "মেহেরপুর", Narail: "নড়াইল", Satkhira: "সাতক্ষীরা",
  Jamalpur: "জামালপুর", Netrokona: "নেত্রকোণা", Sherpur: "শেরপুর",
  Bogura: "বগুড়া", Chapainawabganj: "চাঁপাইনবাবগঞ্জ", Joypurhat: "জয়পুরহাট", Naogaon: "নওগাঁ",
  Natore: "নাটোর", Pabna: "পাবনা", Sirajganj: "সিরাজগঞ্জ",
  Dinajpur: "দিনাজপুর", Gaibandha: "গাইবান্ধা", Kurigram: "কুড়িগ্রাম", Lalmonirhat: "লালমনিরহাট",
  Nilphamari: "নীলফামারী", Panchagarh: "পঞ্চগড়", Thakurgaon: "ঠাকুরগাঁও",
  Habiganj: "হবিগঞ্জ", Moulvibazar: "মৌলভীবাজার", Sunamganj: "সুনামগঞ্জ",
};
