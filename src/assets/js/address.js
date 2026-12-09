const offlineAddressData = { hk: null, tw: null };
const { pinyin } = pinyinPro;

// 元の中国語データを保持しておくオブジェクト
let preservedOriginalAddress = {
  country: '',
  zip: '',
  city: '',
  district: '',
  street: '',
  fullText: ''
};

// 直前に入力されていた住所のキー（内容が変わったかどうかの判定用）
let lastSourceSignature = '';

// 簡易辞書（APIなし時の仮変換用）
const cityDictionary = {
  '北京市': 'Beijing',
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

// 中国語テキストを仮で英語化する関数（将来API呼び出しに差し替える箇所）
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

function romanizeTaiwanName(name) {
  return name.replace(/\p{Script=Han}+/gu, characters => {
    const syllables = pinyin(characters, { toneType: 'none', type: 'array' });
    const word = syllables.map((syllable, index) =>
      index > 0 && /^[aeo]/i.test(syllable) ? "'" + syllable : syllable
    ).join('');
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}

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
  // 住所の各要素を小さい単位から順に並べる。
  const match = normalized.match(taiwanStreetPattern);
  if (!match) return convertChineseToEnglishDraft(normalized);

  const { district, districtType, roadType, section, lane, namedLane, alley,
    locality, number, subNumberBefore, subNumberAfter, details } = match.groups;
  let { road, village, villageType } = match.groups;
  const streetNames = offlineAddressData.tw.roads;
  if (road && !lookupTaiwan(streetNames, road + roadType)) {
    const localityPrefix = road.match(/^(\p{Script=Han}+?)([村里])(.+)$/u);
    if (localityPrefix && lookupTaiwan(streetNames, localityPrefix[3] + roadType)) {
      [, village, villageType, road] = localityPrefix;
    }
  }
  const subNumber = subNumberBefore || subNumberAfter;
  let floor = '';
  let room = '';
  const building = details
    .replace(/(地下|[Bb])?(\d+)[樓楼](?:之(\d+))?/, (_, basement, level, unit) => {
      floor = basement ? 'B' + level : level + 'F';
      if (unit) floor += '-' + unit;
      return ' ';
    })
    .replace(/([A-Za-z]?\d+[A-Za-z]?(?:-\d+)?)室/, (_, unit) => {
      room = 'Room ' + unit;
      return ' ';
    })
    .trim();
  let roadName = '';
  if (road) {
    const direction = road.length > 2 && taiwanDirections[road.slice(-1)];
    roadName = lookupTaiwan(offlineAddressData.tw.roads, road + roadType)
      || (romanizeTaiwanName(direction ? road.slice(0, -1) : road)
        + (direction ? ' ' + direction : '') + ' ' + taiwanRoadTypes[roadType]);
  }

  return [
    room,
    floor,
    romanizeTaiwanName(building),
    'No. ' + number + (subNumber ? '-' + subNumber : ''),
    alley && 'Aly. ' + alley,
    lane && 'Ln. ' + formatSectionNumber(lane),
    namedLane && (lookupTaiwan(offlineAddressData.tw.roads, namedLane + '巷')
      || romanizeTaiwanName(namedLane) + ' Ln.'),
    section && 'Sec. ' + formatSectionNumber(section),
    roadName,
    locality && (lookupTaiwan(offlineAddressData.tw.roads, locality) || romanizeTaiwanName(locality)),
    village && (lookupTaiwan(offlineAddressData.tw.roads, village + villageType)
      || romanizeTaiwanName(village) + ' Vil.'),
    district && (formatTaiwanDistrict(city, district + districtType)
      || romanizeTaiwanName(district) + ' ' + taiwanDistrictTypes[districtType])
  ].filter(Boolean).join(', ');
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

function formatMainlandAddress(city, street, zip) {
  const locality = splitMainlandAreas(normalizeAddressInput(city));
  const streetInput = normalizeAddressInput(street);
  const roadTypes = {
    '大道': 'Avenue', '大街': 'Street', '公路': 'Highway',
    '路': 'Road', '街': 'Street', '巷': 'Lane'
  };
  const match = streetInput.match(/^(.+?)(大道|大街|公路|路|街|巷)(\d+[A-Z]?(?:-\d+[A-Z]?)?)[號号](.*)$/i);
  let parts;

  if (match) {
    const [, head, type, number, details] = match;
    const area = splitMainlandAreas(head);
    const { parts: units, building } = splitBuildingDetails(details, false);
    const roadName = romanizeTaiwanName(area.rest || head) + ' ' + roadTypes[type];
    parts = [...units, romanizeTaiwanName(building), 'No. ' + number + ' ' + roadName];
    if (area.rest) parts.push(...area.areas);
  } else {
    parts = [convertChineseToEnglishDraft(streetInput)];
  }

  parts.push(romanizeTaiwanName(locality.rest), ...locality.areas);
  const address = [...new Set(parts.filter(Boolean))];
  if (zip) address[address.length - 1] = zip.normalize('NFKC') + ' ' + address.at(-1);
  return [...address, 'China'].join(', ');
}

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
let hongKongAmbiguous;
let hongKongMaxNameLength;
const hongKongRegions = {
  '香港島': 'Hong Kong Island',
  '香港': 'Hong Kong',
  '九龍': 'Kowloon',
  '新界': 'New Territories'
};
const hongKongPlaceKinds = ['roads', 'villages', 'buildings', 'estates'];
function initializeHongKongLookup(data) {
  hongKongData = data;
  const kinds = ['areas', ...hongKongPlaceKinds];
  hongKongAmbiguous = Object.fromEntries(
    kinds.map(kind => [kind, new Set(data[kind + 'Ambiguous'])])
  );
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

function splitHongKongAreas(text) {
  const areas = [];
  let rest = normalizeAddressInput(text);

  while (rest) {
    const area = findHongKongPrefix(rest, key =>
      Object.hasOwn(hongKongRegions, key) ? hongKongRegions[key] : lookupHongKong('areas', key)
    );
    if (!area) break;
    const place = findHongKongPrefix(rest, key => hongKongPlaceKinds.some(kind =>
      Object.hasOwn(hongKongData[kind], key) || hongKongAmbiguous[kind].has(key)
    ));
    const remaining = rest.slice(area.length);
    if ((place && place.length >= area.length)
      || /^(?:大道|公路|大街|[道街路巷])/.test(remaining)) break;
    areas.unshift(area.translation);
    rest = remaining.replace(/^[\s,、]+/, '');
  }

  return { areas, rest };
}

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

function formatHongKongRoad(text) {
  const direct = lookupHongKong('roads', text) || lookupHongKong('villages', text);
  if (direct) return direct;
  const { areas, rest } = splitHongKongAreas(text);
  const remainder = lookupHongKong('roads', rest) || lookupHongKong('villages', rest);
  return remainder ? [remainder, ...areas].join(', ') : text;
}

function formatHongKongAddress(city, street) {
  const cityArea = splitHongKongAreas(city);
  const streetArea = splitHongKongAreas(street);
  const normalized = streetArea.rest.replace(/地下(?=(?:[A-Za-z]?\d+[A-Za-z]?室)?$)/, '0樓');
  const match = normalized.match(/^(.+?)(\d+[A-Z]?(?:-\d+[A-Z]?)?)[號号](?![樓楼])(.*)$/i);
  const { parts, building } = splitBuildingDetails(match ? match[3] : normalized, true);
  const road = match && match[2] + ' ' + formatHongKongRoad(match[1].trim());
  // The published address for this estate and street number identifies this building as Tower 2.
  const tower = /^51 Kwai Cheong Road(?:,|$)/i.test(road)
    && /^九龍貿易中心第?[二2]期$/u.test(hongKongLookupKey(building))
    && lookupHongKong('buildings', '九龍貿易中心第二座');
  const address = [
    ...parts.map(part => part === '0/F' ? 'G/F' : part),
    ...(tower ? [tower] : formatHongKongBuilding(building)),
    road,
    ...streetArea.areas,
    cityArea.rest,
    ...cityArea.areas
  ].filter(part => part && !/^Hong Kong$/i.test(part));

  return [...new Set(address), 'Hong Kong'].join(', ');
}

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

function formatAddressDraft(country, city, street, zip) {
  const hasHan = /\p{Script=Han}/u;
  if (/[a-z]{2}/i.test(street) && !hasHan.test(street + city)) {
    const parts = [normalizeEnglishAddress(country, street)];
    for (const field of [city, zip]) {
      if (field && !parts[0].toLowerCase().includes(field.toLowerCase())) parts.push(field);
    }
    return normalizeEnglishAddress(country, parts.filter(Boolean).join(', '));
  }
  if (country === 'China') return formatMainlandAddress(city, street, zip);
  if (country === 'Hong Kong') return formatHongKongAddress(city, street);

  street = street.normalize('NFKC');
  const prefix = findTaiwanCityPrefix(street);
  if (prefix) {
    city = prefix[1];
    street = street.slice(prefix[0].length).replace(/^[\s,、]+/u, '');
  }
  const locality = [formatTaiwanCity(city), zip].filter(Boolean).join(' ');
  return [formatTaiwanStreet(street, city), locality, 'Taiwan'].filter(Boolean).join(', ');
}

function formatEnglishAddressFields(country, city, district, street, zip) {
  const hasHan = /\p{Script=Han}/u;
  const countryName = country === 'China' ? 'China'
    : country === 'Hong Kong' ? 'Hong Kong'
    : 'Taiwan';

  if (/[a-z]{2}/i.test(street) && !hasHan.test(street + city)) {
    return {
      country: countryName,
      city,
      district,
      street: normalizeEnglishAddress(country, street),
      zip
    };
  }

  if (country === 'China') {
    const locality = splitMainlandAreas(normalizeAddressInput(city));
    const districtArea = splitMainlandAreas(normalizeAddressInput(district));
    const streetInput = normalizeAddressInput(street);
    const roadTypes = {
      '大道': 'Avenue', '大街': 'Street', '公路': 'Highway',
      '路': 'Road', '街': 'Street', '巷': 'Lane'
    };
    const match = streetInput.match(/^(.+?)(大道|大街|公路|路|街|巷)(\d+[A-Z]?(?:-\d+[A-Z]?)?)[號号](.*)$/i);
    let streetDraft;

    if (match) {
      const [, head, type, number, details] = match;
      const area = splitMainlandAreas(head);
      const { parts: units, building } = splitBuildingDetails(details, false);
      const roadName = romanizeTaiwanName(area.rest || head) + ' ' + roadTypes[type];
      streetDraft = [
        ...units,
        romanizeTaiwanName(building),
        'No. ' + number + ' ' + roadName
      ].filter(Boolean).join(', ');
    } else {
      streetDraft = convertChineseToEnglishDraft(streetInput);
    }

    return {
      country: countryName,
      city: [...new Set([
        romanizeTaiwanName(locality.rest),
        ...locality.areas
      ].filter(Boolean))].join(', '),
      district: [...new Set([
        romanizeTaiwanName(districtArea.rest),
        ...districtArea.areas
      ].filter(Boolean))].join(', '),
      street: streetDraft,
      zip
    };
  }

  if (country === 'Hong Kong') {
    const cityArea = splitHongKongAreas(city);
    const districtArea = splitHongKongAreas(district);
    const cityDraft = [...cityArea.areas];
    if (cityArea.rest) cityDraft.unshift(cityArea.rest);
    const districtDraft = [...districtArea.areas];
    if (districtArea.rest) districtDraft.unshift(districtArea.rest);
    let streetDraft = formatHongKongAddress('', street);
    if (streetDraft.endsWith(', Hong Kong')) {
      streetDraft = streetDraft.slice(0, -', Hong Kong'.length);
    }
    return {
      country: countryName,
      city: [...new Set(cityDraft)].join(', '),
      district: [...new Set(districtDraft)].join(', '),
      street: streetDraft,
      zip
    };
  }

  let taiwanStreet = street.normalize('NFKC');
  const prefix = findTaiwanCityPrefix(taiwanStreet);
  if (prefix) {
    city = prefix[1];
    taiwanStreet = taiwanStreet.slice(prefix[0].length).replace(/^[\s,、]+/u, '');
  }
  return {
    country: countryName,
    city: formatTaiwanCity(city),
    district: formatTaiwanDistrict(city, district)
      || (
        romanizeTaiwanName(district.replace(/[區区鄉乡鎮镇市县縣]/gu, ''))
        + (taiwanDistrictTypes[district.slice(-1)]
          ? ' ' + taiwanDistrictTypes[district.slice(-1)]
          : '')
      ).trim(),
    street: formatTaiwanStreet(taiwanStreet, city),
    zip
  };
}

// 確認画面へ進む（変換はこのタイミングでのみ実行）
function goToConfirm() {
  const country = document.getElementById('country').value;
  const city = document.getElementById('city').value.trim();
  const district = document.getElementById('district').value.trim();
  const street = document.getElementById('street').value.trim();
  const zip = document.getElementById('zip').value.trim();

  const containsFullTaiwanAddress = country === 'Taiwan' && findTaiwanCityPrefix(street);
  const alreadyEnglish = /[a-z]{2}/i.test(street + district)
    && !/\p{Script=Han}/u.test(street + district);
  if (!street || (!city && !containsFullTaiwanAddress && !alreadyEnglish)) {
    alert('「省・都市」「区」と「番地・建物名・部屋番号」を入力してください。');
    return;
  }

  // 元の中国語住所を保持
  preservedOriginalAddress = {
    country,
    zip,
    city,
    district,
    street,
    fullText: `${country} ${zip} ${city} ${district} ${street}`.trim()
  };
  document.getElementById('orig-address-display').innerText = preservedOriginalAddress.fullText;

  // 入力内容が変わったときだけ変換を実行（同じ内容で戻って再表示したときは手動修正を上書きしない）
  const currentSignature = `${country}|${zip}|${city}|${district}|${street}`;
  if (currentSignature !== lastSourceSignature) {
    const fields = formatEnglishAddressFields(country, city, district, street, zip);
    document.getElementById('en-country-input').value = fields.country;
    document.getElementById('en-city-input').value = fields.city;
    document.getElementById('en-district-input').value = fields.district;
    document.getElementById('en-street-input').value = fields.street;
    document.getElementById('en-zip-input').value = fields.zip;
    lastSourceSignature = currentSignature;
  }

  document.getElementById('lookup-status').hidden = country !== 'Hong Kong'
    || !/\p{Script=Han}/u.test(
      document.getElementById('en-city-input').value
      + document.getElementById('en-district-input').value
      + document.getElementById('en-street-input').value
    );

  // 画面切り替え
  document.getElementById('input-screen').classList.add('hidden');
  document.getElementById('confirm-screen').classList.remove('hidden');
}

// 入力画面へ戻る
function backToInput() {
  document.getElementById('confirm-screen').classList.add('hidden');
  document.getElementById('input-screen').classList.remove('hidden');
}

// 確定処理（英語住所と元の中国語住所の両方を扱う）
function submitAddress() {
  const finalEnglishAddress = [
    document.getElementById('en-street-input').value.trim(),
    document.getElementById('en-district-input').value.trim(),
    document.getElementById('en-city-input').value.trim(),
    document.getElementById('en-zip-input').value.trim(),
    document.getElementById('en-country-input').value.trim()
  ].filter(Boolean).join(', ');

  if (!finalEnglishAddress) {
    alert('英語住所が空になっています。');
    return;
  }

  const payload = {
    englishAddress: finalEnglishAddress,
    originalAddress: preservedOriginalAddress
  };

  alert(
    '確定しました！\n\n' +
    '【英語住所】\n' + payload.englishAddress + '\n\n' +
    '【元の中国語住所】\n' + payload.originalAddress.fullText
  );
}



const addressDataDirectory = new URL('../date/', document.currentScript.src);
const addressDatasets = {
  'Hong Kong': { key: 'hk', filename: 'hong-kong.js' },
  Taiwan: { key: 'tw', filename: 'taiwan.js' }
};

const countryInput = document.getElementById('country');
const nextButton = document.getElementById('next-button');
const publicDataMessage = document.getElementById('lookup-load-message');

// This callback is called only by a bundled local data script.
function registerAddressLookup(key, data) {
  if (key === 'hk') initializeHongKongLookup(data);
  offlineAddressData[key] = data;
}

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
});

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
