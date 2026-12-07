// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {HireFeeVault} from "../src/HireFeeVault.sol";
import {Hire} from "../src/Hire.sol";

contract HireTest is Test {
    HireFeeVault vault;
    Hire hire;
    address client = makeAddr("client");
    address dev = makeAddr("dev");
    address judge = makeAddr("judge");
    address anyone = makeAddr("anyone");

    function setUp() public {
        vault = new HireFeeVault(address(this), makeAddr("treasury"));
        hire = new Hire(address(this), payable(address(vault)), 100);
        vm.deal(client, 100 ether);
    }

    function _terms(address arbiter, uint16 arbiterBps, uint128[] memory amounts) internal view returns (Hire.NewDeal memory) {
        return Hire.NewDeal({
            freelancer: dev,
            arbiter: arbiter,
            arbiterBps: arbiterBps,
            acceptBy: uint40(block.timestamp + 2 days),
            deadline: uint40(block.timestamp + 14 days),
            reviewTime: 3 days,
            title: "Token site and contract",
            terms: "Milestone 1: design. Milestone 2: build and deploy.",
            amounts: amounts
        });
    }

    function _two() internal pure returns (uint128[] memory a) {
        a = new uint128[](2);
        a[0] = 3 ether;
        a[1] = 7 ether;
    }

    function _open(address arbiter, uint16 arbiterBps) internal returns (uint256 id) {
        vm.prank(client);
        id = hire.open{value: 10 ether}(_terms(arbiter, arbiterBps, _two()));
        vm.prank(dev);
        hire.accept(id);
    }

    function test_happyPath() public {
        uint256 id = _open(address(0), 0);
        vm.prank(dev);
        hire.deliver(id, 0, "https://example.com/design");
        vm.prank(client);
        hire.release(id, 0);
        // 3 HYPE less 1%.
        assertEq(hire.owed(dev), 2.97 ether);
        assertEq(address(vault).balance, 0.03 ether);

        vm.prank(dev);
        hire.deliver(id, 1, "deployed");
        vm.prank(client);
        hire.release(id, 1);
        hire.claim(dev);
        assertEq(dev.balance, 9.9 ether);
        assertEq(address(hire).balance, 0);
        (uint32 released,,, uint128 earned) = hire.records(dev);
        assertEq(released, 2);
        assertEq(earned, 9.9 ether);
    }

    function test_silencePaysTheFreelancer() public {
        uint256 id = _open(address(0), 0);
        vm.prank(dev);
        hire.deliver(id, 0, "");
        vm.expectRevert(Hire.TooEarly.selector);
        hire.autoRelease(id, 0);
        vm.warp(block.timestamp + 3 days);
        vm.prank(client);
        vm.expectRevert(Hire.TooLate.selector);
        hire.dispute(id, 0);
        vm.prank(anyone);
        hire.autoRelease(id, 0);
        assertEq(hire.owed(dev), 2.97 ether);
    }

    function test_cancelBeforeAccept() public {
        vm.prank(client);
        uint256 id = hire.open{value: 10 ether}(_terms(address(0), 0, _two()));
        vm.prank(dev);
        vm.expectRevert(Hire.NotAllowed.selector);
        hire.cancel(id);
        vm.prank(client);
        hire.cancel(id);
        vm.prank(dev);
        vm.expectRevert(Hire.WrongStage.selector);
        hire.accept(id);
        hire.claim(client);
        assertEq(client.balance, 100 ether);

        // Once accepted, the client can't cancel.
        uint256 id2 = _open(address(0), 0);
        vm.prank(client);
        vm.expectRevert(Hire.WrongStage.selector);
        hire.cancel(id2);
    }

    function test_acceptWindowAndLateRefund() public {
        vm.prank(client);
        uint256 id = hire.open{value: 10 ether}(_terms(address(0), 0, _two()));
        vm.warp(block.timestamp + 2 days);
        vm.prank(dev);
        vm.expectRevert(Hire.TooLate.selector);
        hire.accept(id);

        uint256 id2 = _open(address(0), 0);
        vm.prank(dev);
        hire.deliver(id2, 0, "");
        vm.prank(client);
        vm.expectRevert(Hire.TooEarly.selector);
        hire.refundLate(id2, 1);
        vm.warp(block.timestamp + 15 days);
        vm.prank(client);
        hire.refundLate(id2, 1); // never delivered
        vm.prank(client);
        vm.expectRevert(Hire.WrongStage.selector);
        hire.refundLate(id2, 0); // delivered: review rules apply, not the deadline
        assertEq(hire.owed(client), 7 ether);
    }

    function test_arbiterDecides() public {
        uint256 id = _open(judge, 500); // 5% to the arbiter
        vm.prank(dev);
        hire.deliver(id, 1, "half done");
        vm.prank(client);
        hire.dispute(id, 1);

        vm.prank(client);
        vm.expectRevert(Hire.NotAllowed.selector);
        hire.decide(id, 1, 0);
        vm.prank(judge);
        vm.expectRevert(Hire.BadTerms.selector);
        hire.decide(id, 1, 6.66 ether + 1); // more than what's left after the 0.35 cut
        vm.prank(judge);
        hire.decide(id, 1, 4 ether);
        assertEq(hire.owed(judge), 0.35 ether);
        assertEq(hire.owed(dev), 3.96 ether);
        assertEq(hire.owed(client), 2.65 ether);
        assertEq(address(vault).balance, 0.04 ether);
        (,, uint32 disputed,) = hire.records(dev);
        assertEq(disputed, 1);
    }

    function test_agreedSplitAndTimeout() public {
        uint256 id = _open(address(0), 0);
        vm.startPrank(dev);
        hire.deliver(id, 0, "");
        hire.deliver(id, 1, "");
        vm.stopPrank();
        vm.startPrank(client);
        hire.dispute(id, 0);
        hire.dispute(id, 1);
        vm.stopPrank();

        // Milestone 0: offers that don't match wait; a matching one settles it.
        vm.prank(client);
        hire.offer(id, 0, 1 ether);
        vm.prank(dev);
        hire.offer(id, 0, 2 ether);
        vm.prank(client);
        hire.offer(id, 0, 2 ether);
        assertEq(hire.owed(dev), 1.98 ether);
        assertEq(hire.owed(client), 1 ether);
        vm.prank(anyone);
        vm.expectRevert(Hire.NotAllowed.selector);
        hire.offer(id, 1, 0);

        // Milestone 1: nobody agrees, and after 60 days it's split in half.
        vm.expectRevert(Hire.TooEarly.selector);
        hire.timeOut(id, 1);
        vm.warp(block.timestamp + 60 days);
        hire.timeOut(id, 1);
        assertEq(hire.owed(client), 1 ether + 3.5 ether);
        assertEq(hire.owed(dev), 1.98 ether + 3.465 ether);
    }

    function test_freelancerRefundsAndClientReleasesEarly() public {
        uint256 id = _open(address(0), 0);
        vm.prank(dev);
        hire.refund(id, 0);
        vm.prank(client);
        hire.release(id, 1); // not delivered yet, paid anyway
        assertEq(hire.owed(client), 3 ether);
        assertEq(hire.owed(dev), 6.93 ether);
        vm.prank(dev);
        vm.expectRevert(Hire.WrongStage.selector);
        hire.deliver(id, 1, "");
        (uint32 released, uint32 refunded,,) = hire.records(dev);
        assertEq(released, 1);
        assertEq(refunded, 1);
    }

    function test_badTerms() public {
        uint128[] memory none = new uint128[](0);
        vm.startPrank(client);
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 0}(_terms(address(0), 0, none));
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 9 ether}(_terms(address(0), 0, _two())); // not the sum
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(_terms(address(0), 100, _two())); // a cut with no arbiter
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(_terms(judge, 1001, _two()));
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(_terms(dev, 0, _two())); // the freelancer can't judge
        Hire.NewDeal memory d = _terms(address(0), 0, _two());
        d.freelancer = client;
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(d);
        d = _terms(address(0), 0, _two());
        d.reviewTime = 1 hours;
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(d);
        d = _terms(address(0), 0, _two());
        d.deadline = d.acceptBy;
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(d);
        d = _terms(address(0), 0, _two());
        d.title = "";
        vm.expectRevert(Hire.BadTerms.selector);
        hire.open{value: 10 ether}(d);
        vm.stopPrank();
        vm.expectRevert(Hire.BadDeal.selector);
        hire.getDeal(0);
    }

    function test_owner() public {
        vm.expectRevert(Hire.InvalidConfig.selector);
        hire.setFee(301);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, client));
        hire.setFee(0);
        hire.setFee(0);
        uint256 id = _open(address(0), 0);
        vm.prank(client);
        hire.release(id, 0);
        assertEq(hire.owed(dev), 3 ether);
        assertEq(hire.dealsOf(dev).length, 1);
        assertEq(hire.getDeal(id).milestones.length, 2);
    }

    /// However a milestone ends, every wei in is owed to someone or went to the vault.
    function testFuzz_accounting(uint96 a0, uint96 a1, uint8 path0, uint8 path1, uint96 split) public {
        uint128[] memory amounts = new uint128[](2);
        amounts[0] = uint128(bound(a0, 1, 40 ether));
        amounts[1] = uint128(bound(a1, 1, 40 ether));
        uint256 total = uint256(amounts[0]) + amounts[1];
        vm.prank(client);
        uint256 id = hire.open{value: total}(_terms(judge, 300, amounts));
        vm.prank(dev);
        hire.accept(id);
        _end(id, 0, path0 % 5, split);
        _end(id, 1, path1 % 5, split);
        assertEq(hire.owed(client) + hire.owed(dev) + hire.owed(judge) + address(vault).balance, total);
        assertEq(address(hire).balance, hire.owed(client) + hire.owed(dev) + hire.owed(judge));
    }

    function _end(uint256 id, uint256 i, uint8 path, uint96 split) internal {
        uint256 amount = hire.getDeal(id).milestones[i].amount;
        if (path == 0) {
            vm.prank(client);
            hire.release(id, i);
            return;
        }
        if (path == 1) {
            vm.prank(dev);
            hire.refund(id, i);
            return;
        }
        vm.prank(dev);
        hire.deliver(id, i, "");
        if (path == 2) {
            vm.warp(block.timestamp + 3 days);
            hire.autoRelease(id, i);
            return;
        }
        vm.prank(client);
        hire.dispute(id, i);
        if (path == 3) {
            vm.prank(judge);
            hire.decide(id, i, bound(split, 0, amount - (amount * 300) / 10_000));
        } else {
            vm.warp(block.timestamp + 60 days);
            hire.timeOut(id, i);
        }
    }
}
