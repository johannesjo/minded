import { setupUpdateInsets } from "@src/ios/shared/setupUpdateInsets";

window.IS_MAIN_MINDED_6622 = true;

import "./indexMainIOS.scss";
// @ts-ignore
import MainIOS from "@src/ios/main/MainIOS";
import { mountAppOverLoadingSky } from "@src/shared/mountApp";

mountAppOverLoadingSky(() => <MainIOS />, setupUpdateInsets);
