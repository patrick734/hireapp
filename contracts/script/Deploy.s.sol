// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {HireFeeVault} from "../src/HireFeeVault.sol";
import {Hire} from "../src/Hire.sol";

/**
 * Deploys Hire on Elysium mainnet: the fee vault and the escrow contract. The fee is FEE_BPS (1%) of HYPE paid to
 * freelancers.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (HireFeeVault vault, Hire hire) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new HireFeeVault(owner, treasury);
        hire = new Hire(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(100))));
        vm.stopBroadcast();
        console2.log("HireFeeVault:", address(vault));
        console2.log("Hire:         ", address(hire));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
