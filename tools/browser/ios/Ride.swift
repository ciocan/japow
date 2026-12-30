import XCTest
@MainActor
final class Ride: XCTestCase {
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    func testLandscape() {
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        XCTAssertEqual(XCUIDevice.shared.orientation, .landscapeLeft)
    }
    func testPortrait() {
        XCUIDevice.shared.orientation = .portrait
        sleep(1)
        XCTAssertEqual(XCUIDevice.shared.orientation, .portrait)
    }
    func testRide() {
        continueAfterFailure = false
        safari.activate()
        XCUIDevice.shared.orientation = .portrait
        let web = safari.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 20))
        let go = web.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'drop in'")).firstMatch
        XCTAssertTrue(go.waitForExistence(timeout: 20))
        go.tap()
        let pause = web.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'pause'")).firstMatch
        XCTAssertTrue(pause.waitForExistence(timeout: 10))
        sleep(1)
        let thumb = safari.coordinate(withNormalizedOffset:CGVector(dx:0.21,dy:0.63))
        thumb.press(forDuration:0.08, thenDragTo:thumb.withOffset(CGVector(dx:50,dy:4)))
        safari.coordinate(withNormalizedOffset:CGVector(dx:0.81,dy:0.59)).tap()
        sleep(1)
        pause.tap()
        let resume = web.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'keep riding'")).firstMatch
        XCTAssertTrue(resume.waitForExistence(timeout:5))
        resume.tap()
        XCTAssertTrue(pause.waitForExistence(timeout: 5))
        sleep(1)
    }
}
