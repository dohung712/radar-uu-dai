// Destination IDs verified against DMX /static/GetFullLocation, 2026-12-10.
export const DELIVERY_DESTINATION={provinceId:1020,districtId:10020,wardId:101468,wardName:'Hòa Cường',provinceName:'Đà Nẵng',address:'351 Nguyễn Hữu Thọ, Phường Hòa Cường, Đà Nẵng'};
export function qualifyDelivery(options,now=Date.now()){
  if(!Array.isArray(options))throw Error('Nguồn thay đổi cấu trúc thời gian giao hàng');
  const slots=[];
  for(const option of options){if(!/giao/i.test(option?.label||''))continue;for(const slot of option.deliverySchedule||[]){const value=slot.deliveryTimestamp;if(typeof value!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(value))continue;const at=Date.parse(value);if(Number.isFinite(at)&&at>=now)slots.push({at,label:String(option.label),window:String(slot.deliveryText||''),fee:Number.isFinite(option.price)?option.price:null})}}
  slots.sort((a,b)=>a.at-b.at);const first=slots[0];
  return {...DELIVERY_DESTINATION,eligible:!!first&&first.at-now<48*3600000,latestAt:first?new Date(first.at).toISOString():null,window:first?.window||'',method:first?.label||'',fee:first?.fee??null,checkedAt:new Date(now).toISOString(),basis:'delivery-slot-end',status:first?'verified':'unknown'};
}
