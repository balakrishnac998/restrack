import Foundation
import LocalAuthentication
import Security

// Chrome native messaging host for Restrack.
// Protocol: each message is a UTF-8 JSON object preceded by its byte length as a 32-bit little-endian integer,
// on stdin (requests) and stdout (responses). Secrets live in the user's login keychain as generic passwords.

let keychainService = "dev.restrack.provider-keys"
let maxMessageBytes = 1_048_576
let accountPattern = try! NSRegularExpression(pattern: "^[A-Za-z0-9_-]{1,128}$")

enum Op: String {
    case ping, has, get, set, delete
}

enum HostErrorCode: String {
    case badRequest, notFound, denied, failure
}

struct HostError: Error {
    let code: HostErrorCode
    let message: String
}

func readMessage() -> [String: Any]? {
    let stdin = FileHandle.standardInput
    let header = stdin.readData(ofLength: 4)
    guard header.count == 4 else { return nil }
    let length = header.withUnsafeBytes { $0.load(as: UInt32.self).littleEndian }
    guard length > 0, length <= maxMessageBytes else { return nil }
    let body = stdin.readData(ofLength: Int(length))
    return (try? JSONSerialization.jsonObject(with: body)) as? [String: Any]
}

func writeMessage(_ object: [String: Any]) {
    guard let body = try? JSONSerialization.data(withJSONObject: object) else { return }
    var length = UInt32(body.count).littleEndian
    let header = Data(bytes: &length, count: 4)
    FileHandle.standardOutput.write(header + body)
}

func baseQuery(account: String) -> [String: Any] {
    [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: keychainService,
        kSecAttrAccount as String: account,
    ]
}

func keychainError(_ status: OSStatus) -> HostError {
    if status == errSecItemNotFound { return HostError(code: .notFound, message: "No key stored for this provider") }
    if status == errSecUserCanceled || status == errSecAuthFailed {
        return HostError(code: .denied, message: "Keychain access was denied")
    }
    let text = SecCopyErrorMessageString(status, nil) as String? ?? "OSStatus \(status)"
    return HostError(code: .failure, message: text)
}

func authenticate(reason: String) throws {
    let context = LAContext()
    var policyError: NSError?
    guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &policyError) else {
        throw HostError(code: .failure, message: policyError?.localizedDescription ?? "Device authentication unavailable")
    }
    let semaphore = DispatchSemaphore(value: 0)
    var granted = false
    context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
        granted = success
        semaphore.signal()
    }
    semaphore.wait()
    if !granted { throw HostError(code: .denied, message: "Touch ID / password confirmation was cancelled") }
}

func has(account: String) throws -> Bool {
    var query = baseQuery(account: account)
    query[kSecReturnAttributes as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    let status = SecItemCopyMatching(query as CFDictionary, nil)
    if status == errSecItemNotFound { return false }
    if status != errSecSuccess { throw keychainError(status) }
    return true
}

func get(account: String, reason: String) throws -> String {
    try authenticate(reason: reason)
    var query = baseQuery(account: account)
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    guard status == errSecSuccess else { throw keychainError(status) }
    guard let data = item as? Data, let secret = String(data: data, encoding: .utf8) else {
        throw HostError(code: .failure, message: "Stored key could not be decoded")
    }
    return secret
}

func set(account: String, secret: String, label: String) throws {
    let data = Data(secret.utf8)
    let update: [String: Any] = [kSecValueData as String: data, kSecAttrLabel as String: label]
    let updateStatus = SecItemUpdate(baseQuery(account: account) as CFDictionary, update as CFDictionary)
    if updateStatus == errSecSuccess { return }
    guard updateStatus == errSecItemNotFound else { throw keychainError(updateStatus) }
    var add = baseQuery(account: account)
    add[kSecValueData as String] = data
    add[kSecAttrLabel as String] = label
    let addStatus = SecItemAdd(add as CFDictionary, nil)
    guard addStatus == errSecSuccess else { throw keychainError(addStatus) }
}

func delete(account: String) throws {
    let status = SecItemDelete(baseQuery(account: account) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw keychainError(status) }
}

func validAccount(_ value: Any?) throws -> String {
    guard let account = value as? String,
          accountPattern.firstMatch(in: account, range: NSRange(account.startIndex..., in: account)) != nil
    else { throw HostError(code: .badRequest, message: "Invalid account identifier") }
    return account
}

func handle(_ request: [String: Any]) throws -> [String: Any] {
    guard let rawOp = request["op"] as? String, let op = Op(rawValue: rawOp) else {
        throw HostError(code: .badRequest, message: "Unknown operation")
    }
    switch op {
    case .ping:
        return ["value": "pong"]
    case .has:
        return ["value": try has(account: try validAccount(request["account"]))]
    case .get:
        let reason = (request["reason"] as? String) ?? "unlock your Restrack API key"
        return ["value": try get(account: try validAccount(request["account"]), reason: reason)]
    case .set:
        guard let secret = request["secret"] as? String, !secret.isEmpty else {
            throw HostError(code: .badRequest, message: "Missing secret")
        }
        let label = (request["label"] as? String) ?? "Restrack API key"
        try set(account: try validAccount(request["account"]), secret: secret, label: label)
        return [:]
    case .delete:
        try delete(account: try validAccount(request["account"]))
        return [:]
    }
}

while let request = readMessage() {
    let id = request["id"] as? String ?? ""
    do {
        var response = try handle(request)
        response["id"] = id
        response["ok"] = true
        writeMessage(response)
    } catch let error as HostError {
        writeMessage(["id": id, "ok": false, "error": ["code": error.code.rawValue, "message": error.message]])
    } catch {
        writeMessage(["id": id, "ok": false, "error": ["code": HostErrorCode.failure.rawValue, "message": "\(error)"]])
    }
}
