// 香港・台湾の公開対訳は、該当地域を選んで確認画面に進むときに読み込む。
const offlineAddressData = { hk: null, tw: null };
const { pinyin } = pinyinPro;

// 確認画面と確定メッセージに出すため、変換前の入力を保持する。
let originalAddressText = '';

// 入力が同じなら、確認画面で手直しした英語住所を上書きしない。
let lastSourceSignature = '';

// address.js：let lastSourceSignature = ''; の直後に追加
let lastSourceName = '';

function formatNameDraft(name) {
  let firstHanRun = true;

  // 漢字の部分だけをローマ字にし、英字や記号はそのまま残す。
  return name.replace(/\p{Script=Han}+/gu, (characters, offset) => {
    const syllables = pinyin(characters, {
      toneType: 'none',
      type: 'array',
      mode: firstHanRun ? 'surname' : undefined,
      surname: 'head'
    });
    firstHanRun = false;

    const prefix = /\p{Script=Latin}$/u.test(name.slice(0, offset)) ? ' ' : '';
    const suffix = /^\p{Script=Latin}/u.test(name.slice(offset + characters.length)) ? ' ' : '';
    const romanized = syllables
      .map(syllable => syllable.charAt(0).toUpperCase() + syllable.slice(1))
      .join(' ');

    return prefix + romanized + suffix;
  });
}

// 公開対訳を使わない箇所で優先する、主要都市の慣用表記。
const cityDictionary = {
  '北京市': 'Beijing',
  '天津市': 'Tianjin',
  '重庆市': 'Chongqing',
  '重慶市': 'Chongqing',
  '上海市': 'Shanghai',
  '广州市': 'Guangzhou',
  '廣州市': 'Guangzhou',
  '深圳市': 'Shenzhen',
  '台北市': 'Taipei City',
  '臺北市': 'Taipei City',
  '新北市': 'New Taipei City',
  '台中市': 'Taichung City',
  '臺中市': 'Taichung City',
  '高雄市': 'Kaohsiung City',
  '香港': 'Hong Kong'
};

// 住所の構造を読み取れないときは、部屋・番地などの目印を英語に置き換え、残りをピンインにする。
function convertChineseToEnglishDraft(text) {
  if (!text) return '';
  if (cityDictionary[text]) return cityDictionary[text];

  let converted = text
    .replace(/(\d+)室/g, 'Room $1, ')
    .replace(/(\d+)[樓楼]/g, '$1F, ')
    .replace(/(\d+)[號号]/g, 'No. $1, ')
    .replace(/路/g, ' Rd., ')
    .replace(/街/g, ' St., ')
    .replace(/大道/g, ' Ave., ')
    .replace(/區|区/g, ' Dist., ')
    .replace(/市/g, ' City, ')
    .replace(/省/g, ' Province, ');

  converted = pinyin(converted, { toneType: 'none', type: 'array', nonZh: 'consecutive' })
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*$/, '')
    .trim();

  return converted;
}

// 中華郵政の対訳表に一致しなかった場合に使う、台湾の市・県名の予備辞書。
const taiwanCityDictionary = {
  '基隆市': 'Keelung City',
  '桃園市': 'Taoyuan City',
  '新竹市': 'Hsinchu City',
  '嘉義市': 'Chiayi City',
  '台南市': 'Tainan City',
  '新竹縣': 'Hsinchu County',
  '苗栗縣': 'Miaoli County',
  '彰化縣': 'Changhua County',
  '南投縣': 'Nantou County',
  '雲林縣': 'Yunlin County',
  '嘉義縣': 'Chiayi County',
  '屏東縣': 'Pingtung County',
  '宜蘭縣': 'Yilan County',
  '花蓮縣': 'Hualien County',
  '台東縣': 'Taitung County',
  '澎湖縣': 'Penghu County',
  '金門縣': 'Kinmen County',
  '連江縣': 'Lienchiang County'
};

const taiwanRoadTypes = { '路': 'Rd.', '街': 'St.', '大道': 'Blvd.' };
const sectionDigits = '〇一二三四五六七八九';

// 地名の漢字部分を声調なしのピンインにし、必要な箇所にアポストロフィーを入れる。
function romanizeTaiwanName(name) {
  return name.replace(/\p{Script=Han}+/gu, characters => {
    const syllables = pinyin(characters, { toneType: 'none', type: 'array' });
    const word = syllables.map((syllable, index) =>
      index > 0 && /^[aeo]/i.test(syllable) ? "'" + syllable : syllable
    ).join('');
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}

// 「二段」「三巷」などに含まれる漢数字を、住所に使う数字にそろえる。
function formatSectionNumber(section) {
  if (/^\d+$/.test(section)) return section;
  if (!section.includes('十')) return sectionDigits.indexOf(section);
  const [tens, units] = section.split('十');
  return (tens ? sectionDigits.indexOf(tens) : 1) * 10
    + (units ? sectionDigits.indexOf(units) : 0);
}

const taiwanDistrictTypes = {
  '區': 'Dist.', '区': 'Dist.', '市': 'City',
  '鄉': 'Township', '乡': 'Township', '鎮': 'Township', '镇': 'Township'
};
const taiwanDirections = {
  '東': 'E.', '东': 'E.', '西': 'W.', '南': 'S.', '北': 'N.'
};
const taiwanAddressNumber = String.raw`\d+|[一二三四五六七八九]?十[一二三四五六七八九]?|[〇一二三四五六七八九]`;
// 台湾の番地欄を、道路・段・巷・弄・番地と、番地以降の建物情報に切り分ける。
const taiwanStreetPattern = new RegExp([
  String.raw`^(?:(?<district>\p{Script=Han}{1,5}?)(?<districtType>[區区鄉乡鎮镇]|市(?![區区])))?`,
  String.raw`(?:(?<road>.+?)(?<roadType>大道|路|街)\s*`,
  String.raw`(?:(?<section>${taiwanAddressNumber})段\s*)?`,
  String.raw`(?:(?:(?<lane>${taiwanAddressNumber})|(?<namedLane>\p{Script=Han}+))巷\s*)?(?:(?<alley>\d+)弄\s*)?`,
  String.raw`|(?:(?<village>\p{Script=Han}+?)(?<villageType>[村里]))?(?<locality>\p{Script=Han}*))`,
  String.raw`(?<number>\d+)(?:[-之](?<subNumberBefore>\d+))?[號号](?:之(?<subNumberAfter>\d+))?(?<details>.*)$`
].join(''), 'u');

function formatTaiwanStreet(text, city) {
  const normalized = text.normalize('NFKC')
    .replace(/[,、]/g, ' ')
    .replace(/(?<=[\p{Script=Han}\d])\s+(?=[\p{Script=Han}\d])/gu, '');
  const match = normalized.match(taiwanStreetPattern);
  if (!match) return { street: convertChineseToEnglishDraft(normalized), building: '', district: '' };

  const { district, districtType, roadType, section, lane, namedLane, alley,
    locality, number, subNumberBefore, subNumberAfter, details } = match.groups;
  let { road, village, villageType } = match.groups;
  const streetNames = offlineAddressData.tw.roads;
  // 村・里を除いた部分が道路名として登録されていれば、村・里と道路を分ける。
  if (road && !lookupTaiwan(streetNames, road + roadType)) {
    const localityPrefix = road.match(/^(\p{Script=Han}+?)([村里])(.+)$/u);
    if (localityPrefix && lookupTaiwan(streetNames, localityPrefix[3] + roadType)) {
      [, village, villageType, road] = localityPrefix;
    }
  }
  const subNumber = subNumberBefore || subNumberAfter;
  let roadName = '';
  if (road) {
    const direction = road.length > 2 && taiwanDirections[road.slice(-1)];
    roadName = lookupTaiwan(offlineAddressData.tw.roads, road + roadType)
      || (romanizeTaiwanName(direction ? road.slice(0, -1) : road)
        + (direction ? ' ' + direction : '') + ' ' + taiwanRoadTypes[roadType]);
  }

  const street = [
    'No. ' + number + (subNumber ? '-' + subNumber : ''),
    alley && 'Aly. ' + alley,
    lane && 'Ln. ' + formatSectionNumber(lane),
    namedLane && (lookupTaiwan(offlineAddressData.tw.roads, namedLane + '巷')
      || romanizeTaiwanName(namedLane) + ' Ln.'),
    section && 'Sec. ' + formatSectionNumber(section),
    roadName,
    locality && (lookupTaiwan(offlineAddressData.tw.roads, locality) || romanizeTaiwanName(locality)),
    village && (lookupTaiwan(offlineAddressData.tw.roads, village + villageType)
      || romanizeTaiwanName(village) + ' Vil.')
  ].filter(Boolean).join(', ');
  return {
    street,
    building: details.trim(),
    district: district ? (formatTaiwanDistrict(city, district + districtType)
      || romanizeTaiwanName(district) + ' ' + taiwanDistrictTypes[districtType]) : ''
  };
}

function formatTaiwanBuilding(text) {
  let floor = '';
  let room = '';
  const building = normalizeAddressInput(text)
    .replace(/(地下|[Bb])?(\d+)[樓楼](?:之(\d+))?/, (_, basement, level, unit) => {
      floor = basement ? 'B' + level : level + 'F';
      if (unit) floor += '-' + unit;
      return ' ';
    })
    .replace(/([A-Za-z]?\d+[A-Za-z]?(?:-\d+)?|[A-Za-z])室/, (_, unit) => {
      room = 'Room ' + unit;
      return ' ';
    })
    .trim();
  return [room, floor, romanizeTaiwanName(building)].filter(Boolean).join(', ');
}

function formatTaiwanCity(city) {
  const name = city.replace(/臺/g, '台').replace(/[县県]/g, '縣')
    .replace(/[园义云东兰莲门连]/g, character =>
      ({
        '园': '園', '义': '義', '云': '雲', '东': '東', '兰': '蘭',
        '莲': '蓮', '门': '門', '连': '連'
      })[character]
    );
  return lookupTaiwan(offlineAddressData.tw.districts, city)
    || lookupTaiwan(offlineAddressData.tw.cities, city)
    || taiwanCityDictionary[name] || convertChineseToEnglishDraft(name);
}

function normalizeAddressInput(text) {
  return text.normalize('NFKC')
    .replace(/(?<=[\p{Script=Han}\d])[\s,、]+(?=[\p{Script=Han}\d])/gu, '')
    .trim();
}

// 香港と中国本土の建物名の末尾から、部屋・階・棟などを外し、地域ごとの表記にする。
function splitBuildingDetails(text, isHongKong) {
  const parts = [];
  const labels = {
    '室': isHongKong ? 'Flat' : 'Room',
    '座': isHongKong ? 'Block' : 'Building',
    '棟': 'Building', '栋': 'Building',
    '號樓': 'Building', '号楼': 'Building',
    '單元': 'Unit', '单元': 'Unit'
  };
  let building = text.trim();
  let match;

  while ((match = building.match(/([A-Z]?\d+[A-Z]?|[A-Z])\s*(號樓|号楼|[座棟栋室樓楼層层]|[單单]元)$/i))) {
    const [, number, type] = match;
    const label = labels[type];
    parts.push(label
      ? label + ' ' + number
      : isHongKong ? number + '/F' : 'Floor ' + number);
    building = building.slice(0, match.index).trim();
  }

  return { parts, building };
}

// 中国本土の省・市・区などを先頭から取り出し、ピンインと行政区の英語表記を組み合わせる。
function splitMainlandAreas(text) {
  const labels = {
    '省': 'Province', '市': 'City',
    '區': 'District', '区': 'District',
    '縣': 'County', '县': 'County',
    '鎮': 'Town', '镇': 'Town'
  };
  const areas = [];
  let rest = text;
  let match;

  while ((match = rest.match(/^(\p{Script=Han}{2,}?)([省區区縣县鎮镇]|市(?![區区]))/u))) {
    const [whole, name, type] = match;
    areas.unshift(cityDictionary[whole] || romanizeTaiwanName(name) + ' ' + labels[type]);
    rest = rest.slice(whole.length);
  }

  return { areas, rest };
}

// 台湾の対訳を引くときは、簡体字や「県」などの表記ゆれをそろえる。
const taiwanLookupVariants = Object.fromEntries(
  Array.from('臺区县県乡镇东号楼园义云兰莲门连', (char, index) =>
    [char, '台區縣縣鄉鎮東號樓園義雲蘭蓮門連'[index]])
);

function taiwanLookupKey(text) {
  return text.normalize('NFKC').replace(/[\s,、]+/g, '')
    .replace(/[臺区县県乡镇东号楼园义云兰莲门连]/g, char => taiwanLookupVariants[char]);
}

function lookupTaiwan(table, text) {
  const key = taiwanLookupKey(text);
  return Object.hasOwn(table, key) ? table[key] : '';
}

function formatTaiwanDistrict(city, district) {
  const local = lookupTaiwan(offlineAddressData.tw.districts, city + district);
  return local ? local.split(', ')[0] : '';
}

function findTaiwanCityPrefix(street) {
  const prefix = street.normalize('NFKC').match(/^(?:[臺台][灣湾][\s,、]*)?(\p{Script=Han}{2,3}?[市縣县県])(?![區区])/u);
  return prefix && lookupTaiwan(offlineAddressData.tw.cities, prefix[1]) ? prefix : null;
}

const hongKongVariants = Object.fromEntries(
  Array.from('岛龙门湾环横杨贸号楼区邨厦观桥涌', (char, index) =>
    [char, '島龍門灣環橫楊貿號樓區邨廈觀橋涌'[index]])
);
let hongKongData;
let hongKongMaxNameLength;
const hongKongRegions = {
  '香港島': 'Hong Kong Island',
  '香港': 'Hong Kong',
  '九龍': 'Kowloon',
  '新界': 'New Territories'
};
const hongKongPlaceKinds = ['roads', 'villages', 'buildings', 'estates'];
// 香港の対訳と、建物名の前方一致で使う最大文字数を準備する。
function initializeHongKongLookup(data) {
  hongKongData = data;
  const kinds = ['areas', ...hongKongPlaceKinds];
  hongKongMaxNameLength = Math.max(
    ...kinds.map(kind =>
      Object.keys(data[kind]).reduce((max, key) => Math.max(max, key.length), 3)
    )
  );
}

function hongKongLookupKey(text) {
  return text.normalize('NFKC').replace(/[\s,、]+/g, '')
    .replace(/[岛龙门湾环横杨贸号楼区邨厦观桥涌]/g, char => hongKongVariants[char]);
}

function lookupHongKong(kind, name) {
  const key = hongKongLookupKey(name);
  return Object.hasOwn(hongKongData[kind], key) ? hongKongData[kind][key] : '';
}

function findHongKongPrefix(text, find) {
  for (let length = Math.min(hongKongMaxNameLength, text.length); length > 0; length--) {
    const prefix = text.slice(0, length);
    const result = find(hongKongLookupKey(prefix));
    if (result) return { length, translation: result };
  }
  return null;
}

// 香港の建物・団地名は対訳を優先し、必要に応じて棟名や「第2期」などを分ける。
function formatHongKongBuilding(text) {
  if (!text) return [];
  const exact = lookupHongKong('buildings', text) || lookupHongKong('estates', text);
  if (exact) return [exact];
  const estate = findHongKongPrefix(text, key => lookupHongKong('estates', key));
  if (estate) {
    const house = text.slice(estate.length).trim();
    return [...formatHongKongBuilding(house), estate.translation];
  }
  const phase = text.match(/^(.*?)第?([0-9]+[A-Z]?|[一二三四五六七八九]?十[一二三四五六七八九]?|[一二兩两三四五六七八九])期$/i);
  if (!phase) return [text];

  const building = phase[1].trim();
  const number = /^\d/.test(phase[2]) ? phase[2]
    : formatSectionNumber(phase[2].replace(/[兩两]/, '二'));
  return [...formatHongKongBuilding(building), 'Phase ' + number];
}

// すでに英語の住所は、空白や区切り記号と、確認済みの香港の表記ゆれを整える。
function normalizeEnglishAddress(country, address) {
  let result = address.replace(/\bNo\.(?=\d)/gi, 'No. ').replace(/[\s,;]+$/, '');
  if (country === 'Hong Kong') {
    result = result.replace(
      /\b(Shatin|Taiwai)\b(?=\s*(?:,|$|\b(?:district|new territories|n\.?t\.?|hong kong)\b))/gi,
      name => name.toLowerCase() === 'shatin' ? 'Sha Tin' : 'Tai Wai'
    );
    if (/\b51 Kwai Cheong Road\b/i.test(result)) {
      result = result.replace(/\bPhase 2,\s*Kowloon Commerce Centre\b|\bKowloon Commerce Centre,?\s+Phase 2\b/i,
        'Kowloon Commerce Centre Tower 2');
    }
  }
  return result;
}

// 北角など、地区欄の地名は文字列全体で照合する。
function formatHongKongLocality(text) {
  const key = hongKongLookupKey(text);
  if (key === '北角') return 'North Point';
  if (key === '荃灣') return 'Tsuen Wan';
  return Object.hasOwn(hongKongRegions, key) ? hongKongRegions[key]
    : lookupHongKong('areas', text) || text;
}

function formatHongKongStreet(text) {
  const normalized = normalizeAddressInput(text).replace(/[–—−]/g, '-');
  const match = normalized.match(/^(.+?)(\d+[A-Z]?(?:-\d+[A-Z]?)?)[號号](?![樓楼])(.*)$/i);
  const name = match ? match[1].trim() : normalized;
  const translated = lookupHongKong('roads', name) || lookupHongKong('villages', name) || name;
  return {
    street: match ? match[2] + ' ' + translated : normalizeEnglishAddress('Hong Kong', translated),
    building: match ? match[3] : ''
  };
}

function formatHongKongBuildingField(text, street) {
  const normalized = normalizeAddressInput(text).replace(/地下(?=(?:[A-Za-z]?\d*[A-Za-z]?室)?$)/u, '0樓');
  const { parts, building } = splitBuildingDetails(normalized, true);
  const buildingKey = hongKongLookupKey(building).replace(/[园枫阁]/g,
    character => ({ '园': '園', '枫': '楓', '阁': '閣' })[character]);
  const goldenMapleCourt = /^富雅花園(?:第?[三3]座)?(?:金楓閣|\(金楓閣\))$/u.test(buildingKey)
    ? 'Golden Maple Court (Block 3), Full Wealth Gardens' : '';
  const tower = /^51 Kwai Cheong Road(?:,|$)/i.test(street)
    && /^九龍貿易中心第?[二2]期$/u.test(hongKongLookupKey(building))
    && lookupHongKong('buildings', '九龍貿易中心第二座');
  return [...parts.map(part => part === '0/F' ? 'G/F' : part),
    ...(tower || goldenMapleCourt ? [tower || goldenMapleCourt] : formatHongKongBuilding(building))].join(', ');
}

function formatMainlandLocality(text) {
  const normalized = normalizeAddressInput(text);
  if (!/\p{Script=Han}/u.test(normalized)) return normalized;
  if (Object.hasOwn(cityDictionary, normalized + '市')) return cityDictionary[normalized + '市'];
  const autonomousRegion = normalized.match(/^(.+?)(?:[壯壮]族|回族|[維维]吾[爾尔])?自治[區区]$/u);
  if (autonomousRegion) return romanizeTaiwanName(autonomousRegion[1]) + ' Autonomous Region';
  const { areas, rest } = splitMainlandAreas(normalized);
  return [romanizeTaiwanName(rest), ...areas].filter(Boolean).join(', ');
}

function formatMainlandStreet(text) {
  const normalized = normalizeAddressInput(text);
  const roadTypes = {
    '大道': 'Avenue', '大街': 'Street', '公路': 'Highway', '路': 'Road', '街': 'Street', '巷': 'Lane'
  };
  const match = normalized.match(/^(.+?)(大道|大街|公路|路|街|巷)(\d+[A-Z]?(?:-\d+[A-Z]?)?)[號号](.*)$/i);
  if (!match) return { street: convertChineseToEnglishDraft(normalized), building: '' };
  const [, head, type, number, building] = match;
  return { street: 'No. ' + number + ' ' + romanizeTaiwanName(head) + ' ' + roadTypes[type], building };
}

function formatMainlandBuilding(text) {
  const { parts, building } = splitBuildingDetails(normalizeAddressInput(text), false);
  return [...parts, romanizeTaiwanName(building)].filter(Boolean).join(', ');
}

function formatAddressFields(entry) {
  const { country, province, city, district, street, building, zip } = entry;
  const postcode = zip.normalize('NFKC');
  if (country === 'China') {
    const road = formatMainlandStreet(street);
    return {
      country, province: formatMainlandLocality(province), city: formatMainlandLocality(city),
      district: formatMainlandLocality(district), street: road.street,
      building: [...new Set([road.building, building].filter(Boolean))].map(formatMainlandBuilding).join(', '),
      zip: postcode
    };
  }

  if (country === 'Hong Kong') {
    const road = formatHongKongStreet(street);
    return {
      country, province: '', city: formatHongKongLocality(city),
      district: formatHongKongLocality(district), street: road.street,
      building: [...new Set([road.building, building].filter(Boolean))]
        .map(value => formatHongKongBuildingField(value, road.street)).join(', '),
      zip: ''
    };
  }

  const normalized = street.normalize('NFKC');
  const prefix = findTaiwanCityPrefix(normalized);
  const taiwanCity = city || (prefix ? prefix[1] : '');
  const roadText = prefix ? normalized.slice(prefix[0].length).replace(/^[\s,、]+/u, '') : normalized;
  const road = formatTaiwanStreet(roadText, taiwanCity);
  return {
    country, province: '', city: formatTaiwanCity(taiwanCity),
    district: formatTaiwanDistrict(taiwanCity, district) || (district
      ? romanizeTaiwanName(district.replace(/[區区鄉乡鎮镇市]$/u, ''))
        + (taiwanDistrictTypes[district.slice(-1)] ? ' ' + taiwanDistrictTypes[district.slice(-1)] : '')
      : road.district),
    street: road.street,
    building: [...new Set([road.building, building].filter(Boolean))].map(formatTaiwanBuilding).join(', '),
    zip: postcode
  };
}

const confirmFieldKeys = ['country', 'province', 'city', 'district', 'street', 'building', 'zip'];
const entryFieldKeys = ['province', 'city', 'hk-region', 'district', 'street', 'building', 'zip'];
const entryDrafts = new Map();
let displayedRegion;

function addressElement(id) {
  return document.getElementById(id);
}

function refreshAddressFields() {
  const country = countryInput.value;
  if (displayedRegion && displayedRegion !== country) {
    entryDrafts.set(displayedRegion, Object.fromEntries(entryFieldKeys.map(key =>
      [key, addressElement(key).value]
    )));
    const draft = entryDrafts.get(country) || {};
    for (const key of entryFieldKeys) addressElement(key).value = draft[key] || '';
  }
  displayedRegion = country;

  const isChina = country === 'China';
  const isHongKong = country === 'Hong Kong';
  const isTaiwan = country === 'Taiwan';
  const municipality = /^(北京|上海|天津|重[慶庆])(?:市)?$/u.test(addressElement('province').value.trim());
  const showCity = isTaiwan || (isChina && !municipality);

  addressElement('province-row').hidden = !isChina;
  addressElement('city-row').hidden = !showCity;
  addressElement('hk-region-row').hidden = !isHongKong;
  addressElement('zip-row').hidden = isHongKong;
  addressElement('en-province-row').hidden = !isChina;
  addressElement('en-city-row').hidden = !showCity && !isHongKong;
  addressElement('en-zip-row').hidden = isHongKong;

  const cityLabel = isTaiwan ? '縣・市 (County / City)' : '市 (City)';
  const districtLabel = isChina ? '区・県・県級市 (District / County)'
    : isTaiwan ? '區・鄉・鎮・縣轄市 (District / Township)'
      : '地区・地名 (District / Locality)';
  addressElement('city-label').textContent = cityLabel;
  addressElement('en-city-label').textContent = isHongKong ? '地域 (Region)' : cityLabel;
  addressElement('district-label').textContent = districtLabel;
  addressElement('en-district-label').textContent = districtLabel;
}

function goToConfirm() {
  const read = id => addressElement(id).value.trim();
  const country = countryInput.value;
  const entry = {
    country,
    province: country === 'China' ? read('province') : '',
    city: country === 'Hong Kong' ? read('hk-region') : addressElement('city-row').hidden ? '' : read('city'),
    district: read('district'),
    street: read('street'),
    building: read('building'),
    zip: country === 'Hong Kong' ? '' : read('zip')
  };

  const pastedTaiwanCity = country === 'Taiwan' && findTaiwanCityPrefix(entry.street);
  if ((country === 'China' && !entry.province)
    || (country !== 'China' && !entry.city && !pastedTaiwanCity)
    || (country === 'China' && !addressElement('city-row').hidden && !entry.city)) {
    alert('省・市、または地域を入力してください。');
    return;
  }
  if (!entry.street && !entry.building) {
    alert('道路名・番地、または建物情報を入力してください。');
    return;
  }
  if (entry.zip && !/^\d{6}$/.test(entry.zip.normalize('NFKC'))) {
    alert('郵便番号は6桁で入力してください。');
    return;
  }

  originalAddressText = [entry.country, entry.zip, entry.province, entry.city,
    entry.district, entry.street, entry.building].filter(Boolean).join(' ');
  addressElement('orig-address-display').innerText = originalAddressText;
  const signature = JSON.stringify(entry);
  if (signature !== lastSourceSignature) {
    const fields = formatAddressFields(entry);
    for (const key of confirmFieldKeys) addressElement('en-' + key + '-input').value = fields[key];
    lastSourceSignature = signature;
  }

  // address.js：goToConfirm() 内の addressElement('lookup-status').hidden の直前に追加
const name = addressElement('recipient-name').value;

// 元の氏名が同じなら、確認画面で手修正した英字氏名を保持する。
if (name !== lastSourceName) {
  addressElement('en-name-input').value = formatNameDraft(name);
  lastSourceName = name;
}

addressElement('name-candidate-note').hidden = !/\p{Script=Han}/u.test(name);

  addressElement('lookup-status').hidden = country !== 'Hong Kong'
    || !['city', 'district', 'street', 'building'].some(key =>
      /\p{Script=Han}/u.test(addressElement('en-' + key + '-input').value));

  addressElement('input-screen').classList.add('hidden');
  addressElement('confirm-screen').classList.remove('hidden');
}

function backToInput() {
  addressElement('confirm-screen').classList.add('hidden');
  addressElement('input-screen').classList.remove('hidden');
}

function submitAddress() {
  const read = key => addressElement('en-' + key + '-input').value.trim();
  const country = read('country');
  const street = read('street');
  const building = read('building');
  const confirmedName = addressElement('en-name-input').value;
  const nameSummary = confirmedName.trim() ? '\n\n【英字氏名】\n' + confirmedName : '';
  if (!street && !building) {
    alert('確定しました！' + nameSummary + '\n\n【英語住所】\n' + finalEnglishAddress
  + '\n\n【元の中国語住所】\n' + originalAddressText);
    return;
  }

  const city = read('city');
  const province = read('province');
  const zip = read('zip');
  const areas = country === 'China' ? [city, [zip, province].filter(Boolean).join(' ')]
    : country === 'Taiwan' ? [[city, zip].filter(Boolean).join(' ')]
      : [/^(Hong Kong|Hong Kong Island)$/i.test(city) ? '' : city];
  const finalEnglishAddress = [building, street, read('district'), ...areas, country]
    .filter(Boolean).join(', ');
  alert('確定しました！\n\n【英語住所】\n' + finalEnglishAddress
    + '\n\n【元の中国語住所】\n' + originalAddressText);
}


// JSファイルの位置を基準に、同梱の住所データへの相対パスを決める。
const addressDataDirectory = new URL('../date/', document.currentScript.src);
const addressDatasets = {
  'Hong Kong': { key: 'hk', filename: 'hong-kong.js' },
  Taiwan: { key: 'tw', filename: 'taiwan.js' }
};

const countryInput = document.getElementById('country');
const nextButton = document.getElementById('next-button');
const publicDataMessage = document.getElementById('lookup-load-message');

// 地域別のデータファイルが呼ぶ。読み込み済みの対訳は同じページ内で再利用する。
function registerAddressLookup(key, data) {
  if (key === 'hk') initializeHongKongLookup(data);
  offlineAddressData[key] = data;
}

// 同梱データのJSだけを読み込む。入力された住所は読み込み先に送らない。
function loadAddressLookup(dataset) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(dataset.filename, addressDataDirectory).href;
    script.onload = () => {
      script.remove();
      if (offlineAddressData[dataset.key]) resolve();
      else reject(new Error('The data file did not register its lookup.'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('The bundled data file could not be read.'));
    };
    document.head.append(script);
  });
}

countryInput.addEventListener('change', () => {
  publicDataMessage.textContent = '';
  refreshAddressFields();
});
addressElement('province').addEventListener('input', refreshAddressFields);
refreshAddressFields();

// 選んだ地域の対訳を初回だけ読み込み、準備ができてから確認画面へ進む。
nextButton.addEventListener('click', async () => {
  const country = countryInput.value;
  const dataset = Object.hasOwn(addressDatasets, country) ? addressDatasets[country] : null;
  if (dataset && !offlineAddressData[dataset.key]) {
    nextButton.disabled = true;
    countryInput.disabled = true;
    publicDataMessage.textContent = '選択した地域の公開データを読み込み中です。';
    try {
      await loadAddressLookup(dataset);
      publicDataMessage.textContent = '';
    } catch {
      publicDataMessage.textContent = '住所データを読み込めませんでした。index.html と assets フォルダが同じ場所にあるか確認してください。';
      return;
    } finally {
      nextButton.disabled = false;
      countryInput.disabled = false;
    }
  }
  goToConfirm();
});

document.getElementById('back-button').addEventListener('click', backToInput);
document.getElementById('submit-button').addEventListener('click', submitAddress);
