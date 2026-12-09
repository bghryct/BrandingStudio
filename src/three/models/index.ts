import type { ModelInput, ProductModel } from './common';
import { buildCan } from './can';
import { buildBottle } from './bottle';
import { buildPerfume } from './perfume';
import { buildCarton } from './carton';
import { buildPillow, buildTube, buildPouch, buildJar } from './packaging';
import { buildNoodles } from './noodles';
import { buildSqueezeTube } from './squeeze';
import { buildTote, buildGarment, buildCap } from './textile';
import { buildCup, buildMug } from './drinkware';
import { buildNotebook, buildWaterBottle } from './merch';
import { buildCard, buildGiftCard, buildLetterhead, buildEnvelope, buildCompliments, buildSticker, buildSwingTag, buildGreetingCard, buildBrochure } from './stationery';
import { buildDevice } from './device';
import { buildPoster, buildRollup, buildFlyer, buildMenu } from './signage';
import { buildBillboard, buildShopSign } from './environment';
import { buildVan } from './vehicle';
import { buildBooth } from './booth';
import { buildAboard } from './aboard';
import { buildReception } from './reception';
import { buildLanyard, buildUmbrella } from './accessories';

export type { ModelInput, ProductModel, PoseParams } from './common';

export function buildModel(input: ModelInput): ProductModel {
  switch (input.template) {
    case 'can': return buildCan(input);
    case 'bottle': return buildBottle(input);
    case 'perfume': return buildPerfume(input);
    case 'tuck-reverse': case 'tuck-straight': case 'mailer': case 'sleeve': case 'paper-bag': return buildCarton(input);
    case 'pillow': return buildPillow(input);
    case 'tube': return buildTube(input);
    case 'pouch': return buildPouch(input);
    case 'jar': return buildJar(input);
    case 'noodles': return buildNoodles(input);
    case 'squeeze-tube': return buildSqueezeTube(input);
    case 'tote': return buildTote(input);
    case 'tee': return buildGarment(input, 'tee');
    case 'hoodie': return buildGarment(input, 'hoodie');
    case 'cap': return buildCap(input);
    case 'cup': return buildCup(input);
    case 'mug': return buildMug(input);
    case 'water-bottle': return buildWaterBottle(input);
    case 'notebook': return buildNotebook(input);
    case 'card': return buildCard(input);
    case 'gift-card': return buildGiftCard(input);
    case 'letterhead': return buildLetterhead(input);
    case 'envelope': return buildEnvelope(input);
    case 'compliments': return buildCompliments(input);
    case 'sticker': return buildSticker(input);
    case 'swing-tag': return buildSwingTag(input);
    case 'greeting-card': return buildGreetingCard(input);
    case 'social': return buildDevice(input);
    case 'poster': return buildPoster(input);
    case 'rollup': return buildRollup(input);
    case 'flyer': return buildFlyer(input);
    case 'billboard': return buildBillboard(input);
    case 'shop-sign': return buildShopSign(input);
    case 'menu': return buildMenu(input);
    case 'van': return buildVan(input);
    case 'booth': return buildBooth(input);
    case 'aboard': return buildAboard(input);
    case 'reception': return buildReception(input);
    case 'brochure': return buildBrochure(input);
    case 'umbrella': return buildUmbrella(input);
    case 'lanyard': return buildLanyard(input);
    default: return buildCan(input);
  }
}
